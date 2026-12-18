CREATE TYPE "CheckoutState" AS ENUM ('CREATING', 'PENDING', 'PAID', 'EXPIRED', 'CANCELLED');
ALTER TABLE "Reward" ADD COLUMN "subscriptionPlan" "Plan", ADD COLUMN "subscriptionDays" INTEGER;
UPDATE "Reward" SET "subscriptionPlan"='PLUS', "subscriptionDays"=30 WHERE "slug"='plus-30-days' AND "kind"='SUBSCRIPTION';
CREATE TABLE "SubscriptionGrant" (
 "id" TEXT NOT NULL, "userId" TEXT NOT NULL, "plan" "Plan" NOT NULL, "sourceKey" TEXT NOT NULL,
 "startsAt" TIMESTAMP(3) NOT NULL, "endsAt" TIMESTAMP(3) NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 CONSTRAINT "SubscriptionGrant_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PaymentCheckout" (
 "id" TEXT NOT NULL, "userId" TEXT NOT NULL, "plan" "Plan" NOT NULL, "amount" INTEGER NOT NULL,
 "currency" TEXT NOT NULL DEFAULT 'INR', "days" INTEGER NOT NULL DEFAULT 30, "mode" TEXT NOT NULL,
 "state" "CheckoutState" NOT NULL DEFAULT 'CREATING', "activeKey" TEXT, "providerId" TEXT, "checkoutUrl" TEXT,
 "expiresAt" TIMESTAMP(3) NOT NULL, "paidAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 "updatedAt" TIMESTAMP(3) NOT NULL,
 CONSTRAINT "PaymentCheckout_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "SubscriptionGrant_sourceKey_key" ON "SubscriptionGrant"("sourceKey");
CREATE INDEX "SubscriptionGrant_userId_plan_endsAt_idx" ON "SubscriptionGrant"("userId","plan","endsAt");
CREATE UNIQUE INDEX "PaymentCheckout_activeKey_key" ON "PaymentCheckout"("activeKey");
CREATE UNIQUE INDEX "PaymentCheckout_providerId_key" ON "PaymentCheckout"("providerId");
CREATE INDEX "PaymentCheckout_userId_createdAt_idx" ON "PaymentCheckout"("userId","createdAt");
ALTER TABLE "SubscriptionGrant" ADD CONSTRAINT "SubscriptionGrant_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PaymentCheckout" ADD CONSTRAINT "PaymentCheckout_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
