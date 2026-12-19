import type { PrismaClient } from "@prisma/client";
import { createHash } from "node:crypto";
import { RewardError } from "./rewards.ts";
const select = {
  id: true,
  title: true,
  detail: true,
  kind: true,
  status: true,
  createdAt: true,
} as const;
export function ideas(db: PrismaClient, userId?: string) {
  return db.idea.findMany({
    where: userId ? { userId } : { status: "PENDING" },
    orderBy: { createdAt: userId ? "desc" : "asc" },
    take: 50,
    select: {
      ...select,
      ...(!userId ? { user: { select: { username: true } } } : {}),
    },
  });
}
export async function submitIdea(
  db: PrismaClient,
  userId: string,
  input: Record<string, unknown>,
) {
  const kind = input?.kind,
    title = typeof input?.title === "string" ? input.title.trim() : "",
    detail = typeof input?.detail === "string" ? input.detail.trim() : "";
  if (
    (kind !== "PROJECT" && kind !== "FEATURE") ||
    title.length < 5 ||
    title.length > 100 ||
    detail.length < 40 ||
    detail.length > 1500 ||
    [title, detail].some((t) => t.includes("\0"))
  )
    throw new RewardError(
      400,
      "INVALID_IDEA",
      "Use a 5–100 character title and 40–1500 characters of detail.",
    );
  const fingerprint = createHash("sha256")
    .update(detail.normalize("NFKC").toLowerCase().replace(/\s+/g, " "))
    .digest("hex");
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id=${userId} FOR UPDATE`;
    if (
      await tx.idea.findUnique({
        where: { userId_fingerprint: { userId, fingerprint } },
      })
    )
      throw new RewardError(
        409,
        "DUPLICATE",
        "You already submitted this idea.",
      );
    if ((await tx.idea.count({ where: { userId, status: "PENDING" } })) >= 3)
      throw new RewardError(
        409,
        "LIMIT",
        "Wait until one of your three ideas is reviewed.",
      );
    return tx.idea.create({
      data: { userId, kind, title, detail, fingerprint },
      select,
    });
  });
}
export function reviewIdea(
  db: PrismaClient,
  id: string,
  actor: string,
  status: unknown,
) {
  if (status !== "APPROVED" && status !== "REJECTED")
    throw new RewardError(400, "INVALID_DECISION", "Choose approve or reject.");
  return db.$transaction(async (tx) => {
    const row = await tx.idea.findUnique({ where: { id } });
    if (!row) throw new RewardError(404, "MISSING", "Idea not found.");
    if (row.userId === actor && status === "APPROVED")
      throw new RewardError(
        403,
        "SELF_REVIEW",
        "Another admin must approve your idea.",
      );
    const result = await tx.idea.updateMany({
      where: { id, status: "PENDING" },
      data: { status, reviewedBy: actor, reviewedAt: new Date() },
    });
    if (!result.count)
      throw new RewardError(
        409,
        "REVIEWED",
        "This idea has already been reviewed.",
      );
    const delta =
      status === "APPROVED" ? (row.kind === "PROJECT" ? 100 : 50) : 0;
    if (delta)
      await tx.creditEvent.create({
        data: { userId: row.userId, sourceKey: "idea:" + id, delta },
      });
    return { status, delta };
  });
}
