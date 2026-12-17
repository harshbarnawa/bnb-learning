-- Initial PostgreSQL schema for the learning platform and account sessions.
CREATE TYPE "Difficulty" AS ENUM ('BASIC','INTERMEDIATE','ADVANCED');
CREATE TYPE "Plan" AS ENUM ('FREE','PLUS','PRO');
CREATE TYPE "PublicationState" AS ENUM ('DRAFT','PUBLISHED','ARCHIVED');
CREATE TABLE "User" (
 "id" TEXT NOT NULL, "email" TEXT NOT NULL, "username" TEXT NOT NULL,
 "name" TEXT NOT NULL DEFAULT '', "phone" TEXT, "avatarUrl" TEXT, "passwordHash" TEXT,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Session" (
 "id" TEXT NOT NULL, "userId" TEXT NOT NULL, "expiresAt" TIMESTAMP(3) NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "LearningModule" (
 "id" TEXT NOT NULL, "slug" TEXT NOT NULL, "title" TEXT NOT NULL,
 CONSTRAINT "LearningModule_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Project" (
 "id" TEXT NOT NULL, "moduleId" TEXT NOT NULL, "slug" TEXT NOT NULL,
 "title" TEXT NOT NULL, "latestVersionId" TEXT,
 CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "ProjectVersion" (
 "id" TEXT NOT NULL, "projectId" TEXT NOT NULL, "number" INTEGER NOT NULL,
 "state" "PublicationState" NOT NULL DEFAULT 'DRAFT', "difficulty" "Difficulty" NOT NULL,
 "accessTier" "Plan" NOT NULL DEFAULT 'FREE',
 CONSTRAINT "ProjectVersion_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Phase" (
 "id" TEXT NOT NULL, "versionId" TEXT NOT NULL, "title" TEXT NOT NULL, "position" INTEGER NOT NULL,
 CONSTRAINT "Phase_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Task" (
 "id" TEXT NOT NULL, "phaseId" TEXT NOT NULL, "logicalKey" TEXT NOT NULL,
 "title" TEXT NOT NULL, "position" INTEGER NOT NULL, "instructions" TEXT NOT NULL,
 "xp" INTEGER NOT NULL DEFAULT 0, "eligible" BOOLEAN NOT NULL DEFAULT true,
 CONSTRAINT "Task_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "Enrollment" (
 "id" TEXT NOT NULL, "userId" TEXT NOT NULL, "projectId" TEXT NOT NULL, "versionId" TEXT NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "Enrollment_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "CreditEvent" (
 "id" TEXT NOT NULL, "userId" TEXT NOT NULL, "sourceKey" TEXT NOT NULL, "delta" INTEGER NOT NULL,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "CreditEvent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");
CREATE INDEX "Session_userId_idx" ON "Session"("userId");
CREATE INDEX "Session_expiresAt_idx" ON "Session"("expiresAt");
CREATE UNIQUE INDEX "LearningModule_slug_key" ON "LearningModule"("slug");
CREATE UNIQUE INDEX "Project_slug_key" ON "Project"("slug");
CREATE UNIQUE INDEX "Project_latestVersionId_key" ON "Project"("latestVersionId");
CREATE UNIQUE INDEX "ProjectVersion_projectId_number_key" ON "ProjectVersion"("projectId","number");
CREATE UNIQUE INDEX "Phase_versionId_position_key" ON "Phase"("versionId","position");
CREATE UNIQUE INDEX "Task_phaseId_position_key" ON "Task"("phaseId","position");
CREATE UNIQUE INDEX "Task_phaseId_logicalKey_key" ON "Task"("phaseId","logicalKey");
CREATE UNIQUE INDEX "Enrollment_userId_projectId_key" ON "Enrollment"("userId","projectId");
CREATE UNIQUE INDEX "CreditEvent_userId_sourceKey_key" ON "CreditEvent"("userId","sourceKey");
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Project" ADD CONSTRAINT "Project_moduleId_fkey" FOREIGN KEY ("moduleId") REFERENCES "LearningModule"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Project" ADD CONSTRAINT "Project_latestVersionId_fkey" FOREIGN KEY ("latestVersionId") REFERENCES "ProjectVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ProjectVersion" ADD CONSTRAINT "ProjectVersion_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Phase" ADD CONSTRAINT "Phase_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "ProjectVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Task" ADD CONSTRAINT "Task_phaseId_fkey" FOREIGN KEY ("phaseId") REFERENCES "Phase"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Enrollment" ADD CONSTRAINT "Enrollment_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "ProjectVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CreditEvent" ADD CONSTRAINT "CreditEvent_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
