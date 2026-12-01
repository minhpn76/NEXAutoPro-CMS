import type { PrismaClient } from "@/generated/prisma/client";

const PLANS = [
  { code: "month", days: 30, sort: 1, th: 99n, la: 39_000n, name: { vi: "1 tháng", en: "1 month", th: "1 เดือน", lo: "1 ເດືອນ" } },
  { code: "year", days: 365, sort: 2, th: 690n, la: 269_000n, name: { vi: "1 năm", en: "1 year", th: "1 ปี", lo: "1 ປີ" } },
  { code: "lifetime", days: -1, sort: 3, th: 1_390n, la: 539_000n, name: { vi: "Vĩnh viễn", en: "Lifetime", th: "ตลอดชีพ", lo: "ຕະຫຼອດຊີບ" } },
];

// The markets: Thailand and Laos (not Vietnam). Starting prices are placeholders, set the real ones in the CMS.
const COUNTRIES = [
  { code: "TH", name: "ประเทศไทย", currency: "THB" as const, isDefault: true, sort: 1 },
  { code: "LA", name: "ລາວ", currency: "LAK" as const, isDefault: false, sort: 2 },
];

/** The starting countries and plans, priced in both. Leaves existing rows alone. */
export async function seedPlans(prisma: PrismaClient) {
  for (const c of COUNTRIES) await prisma.country.upsert({ where: { code: c.code }, update: {}, create: c });
  for (const p of PLANS) {
    await prisma.plan.upsert({
      where: { code: p.code },
      update: {},
      create: { code: p.code, days: p.days, sort: p.sort, name: p.name, prices: { create: [{ countryCode: "TH", amount: p.th }, { countryCode: "LA", amount: p.la }] } },
    });
  }
}
