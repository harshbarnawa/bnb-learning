import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();
const base = "http://127.0.0.1:4000/api/v1";
async function call(path, method = "GET", body, cookie = "") {
  const response = await fetch(base + path, {
    method,
    headers: {
      "x-bnb-request": "1",
      ...(cookie ? { cookie } : {}),
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { response, data: await response.json() };
}
const suffix = Date.now().toString(36);
async function register(prefix) {
  const result = await call("/auth/register", "POST", {
    name: "CI " + prefix,
    username: prefix + suffix,
    email: prefix + suffix + "@example.com",
    password: "test-password-123456",
    role: "ADMIN",
  });
  assert.equal(result.response.status, 201);
  assert.equal(result.data.data.role, "STUDENT");
  return {
    id: result.data.data.id,
    cookie: result.response.headers.get("set-cookie").split(";")[0],
  };
}
import {
  verifyGithubEvidence,
  recordCompletion,
} from "../../apps/api/src/verification.ts";
test("portfolio verification, XP, badge and reviewed idea credits", async () => {
  try {
    const u = await register("lab"),
      admin = await register("review");
    const post = (path, body, user = u) =>
      call(path, "POST", body, user.cookie);
    const get = async (path) =>
      (await call(path, "GET", undefined, u.cookie)).data.data;
    const id = (await post("/projects/portfolio/enroll")).data.data.id;
    const path = "/enrollments/" + id;
    const phases = (await get(path)).version.phases;
    assert.equal(phases.length, 5);
    const task = (i) => path + "/tasks/" + phases[i].tasks[0].id;
    assert.equal((await post(task(1) + "/proof")).response.status, 409);
    const token = (await post(task(0) + "/proof")).data.data.token;
    const article =
      '<article><h3>Demo</h3><p>A site</p><a href="https://example.com">Link</a></article>';
    const files = {
      ".bnb-verification": token,
      "index.html":
        '<!doctype html><title>Me</title><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="style.css"><header><h1>Test</h1></header><nav><a href="#about">About</a><a href="#projects">Work</a><a href="#contact">Contact</a></nav><main><section id="about"><h2>Hi</h2><p>I am a developer learning to write accessible pages.</p></section><section id="projects">' +
        article.repeat(2) +
        '</section></main><footer id="contact"><a href="mailto:me@example.com">Email</a></footer>',
      "style.css":
        "body{font-family:Arial}#projects{display:grid;grid-template-columns:1fr 1fr}@media(max-width:600px){#projects{grid-template-columns:1fr}}",
    };
    const commitSha = "c".repeat(40);
    const fake = async (url) => {
      const p = new URL(url).pathname;
      if (p.endsWith("/portfolio"))
        return Response.json({
          id: 123456,
          full_name: "tester/portfolio",
          private: false,
          default_branch: "main",
        });
      if (p.endsWith("/main")) return Response.json({ sha: commitSha });
      const bytes = Buffer.from(files[p.split("/").pop()]);
      return Response.json({
        type: "file",
        size: bytes.length,
        encoding: "base64",
        content: bytes.toString("base64"),
      });
    };
    for (let i = 0; i < 5; i++) {
      assert.equal((await get(task(i))).verificationKind, "LAB_CHECK");
      const data = await verifyGithubEvidence(
        { owner: "tester", repo: "portfolio", commitSha },
        token,
        fake,
        { slug: "portfolio", key: "portfolio-" + (i + 1) },
      );
      const save = () =>
        recordCompletion(db, u.id, id, phases[i].tasks[0].id, token, data);
      await save();
      assert.equal((await save()).alreadyVerified, true);
      const receipt=(await get(path)).completion;
      if(i<4)assert.equal(receipt,null);
      else {
        assert.equal(receipt.xp,100);
        assert.equal(receipt.credits,1);
        assert.equal(receipt.badge.id,"project:"+id);
        assert.equal(receipt.badge.title,"HTML & CSS Portfolio");
        assert.ok(Number.isFinite(Date.parse(receipt.completedAt)));
      }
      const summary = await get("/dashboard");
      assert.deepEqual(
        [summary.xp, summary.credits, summary.projectBadges.length],
        [20 * (i + 1), Number(i === 4), Number(i === 4)],
      );
    }
    const idea = {
      title: "New project",
      kind: "PROJECT",
      detail:
        "Implement an interactive dashboard to compare city temperatures.",
    };
    assert.equal((await post("/ideas", idea)).response.status, 403);
    await db.user.update({
      where: { id: u.id },
      data: { emailVerifiedAt: new Date() },
    });
    await db.user.update({ where: { id: admin.id }, data: { role: "ADMIN" } });
    const proposal = (await post("/ideas", idea)).data.data;
    assert.equal((await post("/ideas", idea)).response.status, 409);
    const review = (id, who = admin, status = "APPROVED") =>
      post("/admin/ideas/" + id, { status }, who);
    assert.equal((await review(proposal.id, u)).response.status, 403);
    const results = await Promise.all([
      review(proposal.id),
      review(proposal.id),
    ]);
    assert.deepEqual(results.map((x) => x.response.status).sort(), [200, 409]);
    const feature = (
      await post("/ideas", {
        ...idea,
        kind: "FEATURE",
        detail: idea.detail + " Add an export button.",
      })
    ).data.data;
    assert.equal((await review(feature.id)).data.data.delta, 50);
    const rejected = (
      await post("/ideas", { ...idea, detail: idea.detail + " Draw charts." })
    ).data.data;
    assert.equal(
      (await review(rejected.id, admin, "REJECTED")).data.data.delta,
      0,
    );
    assert.equal((await get("/dashboard")).credits, 151);
  } finally {
    await db.$disconnect();
  }
});
