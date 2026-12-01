import { beforeEach } from "vitest";
import { prisma } from "@/lib/db";
import { seedPlans } from "@/lib/seed";
import { resetRateLimits } from "@/lib/ratelimit";

/** Empties every table and puts the seed plans back, so each test starts from the same state. */
export async function resetDb() {
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length) await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);
  await seedPlans(prisma);
}

beforeEach(async () => {
  resetRateLimits();
  await resetDb();
});
