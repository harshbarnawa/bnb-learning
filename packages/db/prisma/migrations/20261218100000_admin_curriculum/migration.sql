CREATE TYPE "TaskChecker" AS ENUM ('NONE', 'GITHUB_REACT_SETUP', 'VITE_RUNTIME');
ALTER TABLE "Task" ADD COLUMN "checker" "TaskChecker" NOT NULL DEFAULT 'NONE';
ALTER TABLE "ProjectVersion" ADD COLUMN "revision" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "publishedAt" TIMESTAMP(3),
ADD COLUMN "publishedById" TEXT;
ALTER TABLE "ProjectVersion" ADD CONSTRAINT "ProjectVersion_publishedById_fkey" FOREIGN KEY ("publishedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
-- Preserve existing supported Todo checks without changing IDs or enrollment versions.
UPDATE "Task" t SET "checker" = CASE WHEN t."logicalKey" = 'setup' THEN 'GITHUB_REACT_SETUP'::"TaskChecker" ELSE 'VITE_RUNTIME'::"TaskChecker" END
FROM "Phase" ph, "ProjectVersion" v, "Project" p
WHERE t."phaseId" = ph."id" AND ph."versionId" = v."id" AND v."projectId" = p."id"
AND p."slug" = 'todo' AND v."number" = 1 AND ph."position" = 1 AND t."logicalKey" IN ('setup','dependencies');
