import { labs, portfolio } from "../../contracts/src/labs.ts";
export async function publishLabs(db) {
  const task = (
    logicalKey,
    title,
    instructions,
    xp = 50,
    checker = "LAB_CHECK",
  ) => ({ logicalKey, title, instructions, xp, checker, position: 1 });
  const phase = (title, t) => ({ title, tasks: [t] });
  const entries = [
    {
      slug: "portfolio",
      title: "HTML & CSS Portfolio",
      plan: "FREE",
      level: "BASIC",
      phases: portfolio.map(([title, body], i) =>
        phase(
          title,
          task(
            "portfolio-" + (i + 1),
            title,
            body +
              "\n\nUse a separate public GitHub repository. Keep index.html, style.css and .bnb-verification at the repository root. Commit and push your changes. Each check includes the earlier requirements.",
            20,
          ),
        ),
      ),
    },
    ...labs.map((l) => ({
      ...l,
      phases: [
        phase(
          l.slug === "react-starter"
            ? "Create and publish a React starter"
            : "Set up the workspace",
          task(
            "setup",
            "Publish your React starter",
            "Run npm create vite@latest . -- --template react in an empty folder, then npm install and npm run dev. Use a new public repository. Push package.json, index.html, src/App.jsx and your BNB proof.\nExpected result: a Vite starter on the default branch. Setup checks committed files only.",
            50,
            "GITHUB_REACT_SETUP",
          ),
        ),
        ...l.features.map((f, i) =>
          phase(
            f.title,
            task(
              "logic-" + (i + 1),
              f.title,
              "In src/logic.js add this named export and keep earlier functions in the file. Use only ordinary JavaScript without external imports.\n\nexport function " +
                f.signature +
                " { /* your solution */ }\n\n" +
                f.goal +
                "\nExample: " +
                f.signature.split("(")[0] +
                "(" +
                f.cases[0][0].map((x) => JSON.stringify(x)).join(", ") +
                ") → " +
                JSON.stringify(f.cases[0][1]) +
                ". Push and submit the latest commit.",
            ),
          ),
        ),
        phase(
          "Wire up the interface",
          task(
            "interface",
            "Build and test the interface",
            l.ui +
              "\n\nIn src/App.jsx or src/App.tsx import the named functions from ./logic.js and call each one. Use useState, " +
              l.event +
              " and these JSX elements: " +
              l.tags.join(", ") +
              ". Run npm run build and try the edge cases locally. The checker retests your functions and inspects JSX, not visual design or browser behavior.",
            100,
          ),
        ),
      ],
    })),
  ];
  await db.$transaction(
    async (tx) => {
      const mod = await tx.learningModule.upsert({
        where: { slug: "web-foundations" },
        create: { slug: "web-foundations", title: "HTML & CSS" },
        update: {},
      });
      const react = await tx.learningModule.findUniqueOrThrow({
        where: { slug: "mern" },
      });
      for (const l of entries) {
        const p = await tx.project.upsert({
          where: { slug: l.slug },
          create: {
            slug: l.slug,
            title: l.title,
            moduleId: l.slug === "portfolio" ? mod.id : react.id,
          },
          update: {},
          include: {
            versions: { include: { phases: { include: { tasks: true } } } },
          },
        });
        const old = p.versions[0];
        if (
          p.versions.length &&
          (p.versions.length !== 1 ||
            ![
              "react-starter",
              "todo",
              "notes",
              "chat",
              "stream",
              "store",
            ].includes(l.slug) ||
            p.latestVersionId !== old.id ||
            old.publishedById ||
            old.number !== 1 ||
            (l.slug !== "react-starter" &&
              !old.phases.some((f) =>
                f.tasks.some((t) => t.checker === "NONE"),
              )))
        )
          continue;
        const version = await tx.projectVersion.create({
          data: {
            projectId: p.id,
            number: p.versions.length + 1,
            difficulty: l.level,
            accessTier: l.plan,
            state: "PUBLISHED",
            publishedAt: new Date(),
            phases: {
              create: l.phases.map((f, i) => ({
                position: i + 1,
                title: f.title,
                tasks: { create: f.tasks },
              })),
            },
          },
        });
        await tx.project.update({
          where: { id: p.id },
          data: { latestVersionId: version.id },
        });
        // Upgrade untouched starter enrollments only. Never detach a proof or erase progress.
        if (old)
          await tx.enrollment.updateMany({
            where: {
              versionId: old.id,
              proof: null,
              completions: { none: {} },
              runtimeJobs: { none: {} },
            },
            data: { versionId: version.id },
          });
      }
      await tx.reward.updateMany({
        where: {
          slug: "plus-30-days",
          revision: 1,
          active: false,
          stock: 0,
          creditCost: 0,
        },
        data: {
          title: "Plus access · 30 days",
          description:
            "Unlock all Plus projects for 30 days. No automatic renewal. Limited launch stock.",
          active: true,
          stock: 5,
          creditCost: 500,
          revision: { increment: 1 },
        },
      });
    },
    { timeout: 45000 },
  );
}
