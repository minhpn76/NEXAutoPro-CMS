import { prisma } from "./db";
import { STATS_TZ } from "./stats";

const DAY_MS = 86_400_000;
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: STATS_TZ }); // YYYY-MM-DD
const planName = (name: unknown) => (name as Record<string, string>).vi ?? (name as Record<string, string>).en ?? "";

/**
 * The money collected (paid orders, by the day they were paid, UTC+7), per currency: all time, today, the last 7 days,
 * this calendar month; refunds counted apart. Also per country and plan, and the last 12 months.
 */
// ponytail: reads every paid/refunded order; move the sums into SQL when orders reach the hundreds of thousands
export async function revenueSummary(now = new Date()) {
  const [orders, countries] = await Promise.all([
    prisma.order.findMany({
      where: { status: { in: ["PAID", "REFUNDED"] }, paidAt: { not: null } },
      select: { amount: true, currency: true, country: true, status: true, paidAt: true, plan: { select: { id: true, name: true, sort: true } } },
    }),
    prisma.country.findMany(),
  ]);
  const today = dayKey.format(now);
  const weekStart = dayKey.format(new Date(now.getTime() - 6 * DAY_MS));
  const month = today.slice(0, 7);

  const byCurrency = new Map<string, { currency: string; total: number; today: number; last7d: number; thisMonth: number; orders: number; refunded: number; refundedOrders: number }>();
  const byPlan = new Map<string, { country: string; countryName: string; plan: string; currency: string; orders: number; amount: number; sort: number }>();
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1 - (11 - i), 1));
    return d.toISOString().slice(0, 7);
  });
  const byMonth = new Map(months.map((m) => [m, {} as Record<string, number>]));

  for (const o of orders) {
    const amount = Number(o.amount);
    const day = dayKey.format(o.paidAt!);
    const c = byCurrency.get(o.currency) ?? { currency: o.currency, total: 0, today: 0, last7d: 0, thisMonth: 0, orders: 0, refunded: 0, refundedOrders: 0 };
    byCurrency.set(o.currency, c);
    if (o.status === "REFUNDED") {
      c.refunded += amount;
      c.refundedOrders++;
      continue;
    }
    c.total += amount;
    c.orders++;
    if (day === today) c.today += amount;
    if (day >= weekStart && day <= today) c.last7d += amount;
    if (day.startsWith(month)) c.thisMonth += amount;
    const m = byMonth.get(day.slice(0, 7));
    if (m) m[o.currency] = (m[o.currency] ?? 0) + amount;
    const key = `${o.country}:${o.plan.id}`;
    const country = countries.find((x) => x.code === o.country);
    const p = byPlan.get(key) ?? { country: o.country, countryName: country?.name ?? o.country, plan: planName(o.plan.name), currency: o.currency, orders: 0, amount: 0, sort: country?.sort ?? 99 };
    p.orders++;
    p.amount += amount;
    byPlan.set(key, p);
  }

  return {
    byCurrency: [...byCurrency.values()].sort((a, b) => a.currency.localeCompare(b.currency)),
    byPlan: [...byPlan.values()].sort((a, b) => a.sort - b.sort || b.amount - a.amount).map(({ sort: _, ...rest }) => rest),
    byMonth: months.map((m) => ({ month: m, amounts: byMonth.get(m)! })),
  };
}

export type RevenueSummary = Awaited<ReturnType<typeof revenueSummary>>;
