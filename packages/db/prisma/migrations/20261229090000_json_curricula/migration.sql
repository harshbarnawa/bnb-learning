-- Existing tasks retain their checker and pinned version.
ALTER TYPE "TaskChecker" ADD VALUE 'JSON_CHECK' BEFORE 'LAB_CHECK';
ALTER TABLE "ProjectVersion" ADD COLUMN "guide" JSONB;
ALTER TABLE "Task" ADD COLUMN "verification" JSONB;
