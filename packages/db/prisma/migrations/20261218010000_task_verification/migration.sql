CREATE TABLE "RepositoryProof" (
    "enrollmentId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "repositoryId" TEXT,
    "repositoryFullName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RepositoryProof_pkey" PRIMARY KEY ("enrollmentId")
);
CREATE TABLE "TaskCompletion" (
    "id" TEXT NOT NULL,
    "enrollmentId" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "repositoryId" TEXT NOT NULL,
    "commitSha" TEXT NOT NULL,
    "xp" INTEGER NOT NULL,
    "credits" INTEGER NOT NULL,
    "verifiedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "TaskCompletion_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "RepositoryProof_token_key" ON "RepositoryProof"("token");
CREATE UNIQUE INDEX "RepositoryProof_repositoryId_key" ON "RepositoryProof"("repositoryId");
CREATE UNIQUE INDEX "TaskCompletion_enrollmentId_taskId_key" ON "TaskCompletion"("enrollmentId", "taskId");
CREATE INDEX "TaskCompletion_taskId_idx" ON "TaskCompletion"("taskId");
CREATE INDEX "TaskCompletion_verifiedAt_idx" ON "TaskCompletion"("verifiedAt");
ALTER TABLE "RepositoryProof" ADD CONSTRAINT "RepositoryProof_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TaskCompletion" ADD CONSTRAINT "TaskCompletion_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "Enrollment"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "TaskCompletion" ADD CONSTRAINT "TaskCompletion_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "Task"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
