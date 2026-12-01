-- Markets: plans, prices and currency per country (replaces one price per currency)
CREATE TABLE "Country" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "currency" "Currency" NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "sort" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "Country_pkey" PRIMARY KEY ("code")
);
INSERT INTO "Country" ("code", "name", "currency", "active", "isDefault", "sort") VALUES
    ('VN', 'Việt Nam', 'VND', true, true, 1),
    ('TH', 'ประเทศไทย', 'THB', true, false, 2),
    ('LA', 'ລາວ', 'LAK', true, false, 3);

-- Prices: VND → VN, THB → TH, LAK → LA; USD had no market and is dropped
ALTER TABLE "PlanPrice" ADD COLUMN "countryCode" TEXT;
UPDATE "PlanPrice" SET "countryCode" = CASE "currency" WHEN 'VND' THEN 'VN' WHEN 'THB' THEN 'TH' WHEN 'LAK' THEN 'LA' END;
DELETE FROM "PlanPrice" WHERE "countryCode" IS NULL;
ALTER TABLE "PlanPrice" DROP CONSTRAINT "PlanPrice_pkey";
ALTER TABLE "PlanPrice" DROP COLUMN "currency";
ALTER TABLE "PlanPrice" ALTER COLUMN "countryCode" SET NOT NULL;
ALTER TABLE "PlanPrice" ADD CONSTRAINT "PlanPrice_pkey" PRIMARY KEY ("planId", "countryCode");
ALTER TABLE "PlanPrice" ADD CONSTRAINT "PlanPrice_countryCode_fkey" FOREIGN KEY ("countryCode") REFERENCES "Country"("code") ON DELETE CASCADE ON UPDATE CASCADE;

-- Accounts so far were Vietnamese
ALTER TABLE "User" ADD COLUMN "country" TEXT;
UPDATE "User" SET "country" = 'VN' WHERE "role" = 'USER';

-- Orders: the country their currency belongs to
ALTER TABLE "Order" ADD COLUMN "country" TEXT;
UPDATE "Order" SET "country" = CASE "currency" WHEN 'THB' THEN 'TH' WHEN 'LAK' THEN 'LA' ELSE 'VN' END;
ALTER TABLE "Order" ALTER COLUMN "country" SET NOT NULL;
