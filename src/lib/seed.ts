import type { PrismaClient } from "@/generated/prisma/client";

const PLANS = [
  { code: "month", days: 30, sort: 1, vnd: 59_000n, name: { vi: "1 tháng", en: "1 month", th: "1 เดือน", lo: "1 ເດືອນ" } },
  { code: "year", days: 365, sort: 2, vnd: 399_000n, name: { vi: "1 năm", en: "1 year", th: "1 ปี", lo: "1 ປີ" } },
  { code: "lifetime", days: -1, sort: 3, vnd: 799_000n, name: { vi: "Vĩnh viễn", en: "Lifetime", th: "ตลอดชีพ", lo: "ຕະຫຼອດຊີບ" } },
];

/** The starting plans (VND only; prices in other currencies are set in the CMS). Leaves existing plans alone. */
export async function seedPlans(prisma: PrismaClient) {
  for (const p of PLANS) {
    await prisma.plan.upsert({
      where: { code: p.code },
      update: {},
      create: { code: p.code, days: p.days, sort: p.sort, name: p.name, prices: { create: { currency: "VND", amount: p.vnd } } },
    });
  }
}
