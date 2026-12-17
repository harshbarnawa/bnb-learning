CREATE TYPE "RuntimeJobState" AS ENUM ('QUEUED', 'RUNNING', 'PASSED', 'FAILED', 'ERROR');
CREATE TABLE "RuntimeJob" (
    "id" TEXT NOT NULL,
    "enrollmentId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "repositoryId" TEXT NOT NULL,
    "repositoryFullName" TEXT NOT NULL,
    "commitSha" TEXT NOT NULL,
    "state" "RuntimeJobState" NOT NULL DEFAULT 'QUEUED',
    "activeKey" TEXT,
    "leaseToken" TEXT,
    "leaseExpiresAt" TIMESTAMP(3),
    "message" TEXT NOT NULL DEFAULT 'Waiting for the verification worker.',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "RuntimeJob_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RuntimeJob_activeKey_key" ON "RuntimeJob"("activeKey");
CREATE INDEX "RuntimeJob_state_createdAt_idx" ON "RuntimeJob"("state", "createdAt");
CREATE INDEX "RuntimeJob_enrollmentId_taskId_createdAt_idx" ON "RuntimeJob"("enrollmentId", "taskId", "createdAt");
ALTER TABLE "RuntimeJob" ADD CONSTRAINT "RuntimeJob_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RuntimeJob" ADD CONSTRAINT "RuntimeJob_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
