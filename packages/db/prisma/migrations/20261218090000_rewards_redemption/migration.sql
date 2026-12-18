CREATE TYPE "UserRole" AS ENUM ('STUDENT', 'ADMIN');
ALTER TABLE "User" ADD COLUMN "role" "UserRole" NOT NULL DEFAULT 'STUDENT';
CREATE TYPE "RewardKind" AS ENUM ('MERCHANDISE', 'SUBSCRIPTION');
CREATE TYPE "RedemptionStatus" AS ENUM ('REQUESTED', 'PROCESSING', 'FULFILLED', 'CANCELLED');
CREATE TABLE "Reward" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "kind" "RewardKind" NOT NULL,
    "creditCost" INTEGER NOT NULL DEFAULT 0,
    "stock" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Reward_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Reward_inventory_check" CHECK ("stock" >= 0 AND "creditCost" >= 0)
);
CREATE TABLE "Redemption" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "rewardId" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "rewardTitle" TEXT NOT NULL,
    "kind" "RewardKind" NOT NULL,
    "creditCost" INTEGER NOT NULL,
    "status" "RedemptionStatus" NOT NULL DEFAULT 'REQUESTED',
    "recipient" TEXT,
    "deliveryAddress" TEXT,
    "deliveryPhone" TEXT,
    "reference" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Redemption_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Redemption_cost_check" CHECK ("creditCost" > 0)
);
CREATE TABLE "RedemptionEvent" (
    "id" TEXT NOT NULL,
    "redemptionId" TEXT NOT NULL,
    "actorId" TEXT,
    "status" "RedemptionStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "RedemptionEvent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "Reward_slug_key" ON "Reward"("slug");
CREATE INDEX "Reward_active_kind_idx" ON "Reward"("active", "kind");
CREATE UNIQUE INDEX "Redemption_userId_idempotencyKey_key" ON "Redemption"("userId", "idempotencyKey");
CREATE INDEX "Redemption_userId_createdAt_idx" ON "Redemption"("userId", "createdAt");
CREATE INDEX "Redemption_status_createdAt_idx" ON "Redemption"("status", "createdAt");
CREATE INDEX "RedemptionEvent_redemptionId_createdAt_idx" ON "RedemptionEvent"("redemptionId", "createdAt");
ALTER TABLE "Redemption" ADD CONSTRAINT "Redemption_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Redemption" ADD CONSTRAINT "Redemption_rewardId_fkey" FOREIGN KEY ("rewardId") REFERENCES "Reward"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RedemptionEvent" ADD CONSTRAINT "RedemptionEvent_redemptionId_fkey" FOREIGN KEY ("redemptionId") REFERENCES "Redemption"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "RedemptionEvent" ADD CONSTRAINT "RedemptionEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
