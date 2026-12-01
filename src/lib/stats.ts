import { prisma } from "./db";

/** VN, TH and LA all keep UTC+7: "today" and the daily charts follow it. */
export const STATS_TZ = "Asia/Bangkok";
const DAY_MS = 86_400_000;
const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: STATS_TZ });

/** The last [n] days as YYYY-MM-DD in STATS_TZ, oldest first, each with the count found (0 if none). */
function series(rows: { d: string; c: bigint }[], n: number, now: Date) {
  const counts = new Map(rows.map((r) => [r.d, Number(r.c)]));
  return Array.from({ length: n }, (_, i) => {
    const day = dayKey.format(new Date(now.getTime() - (n - 1 - i) * DAY_MS));
    return { day, count: counts.get(day) ?? 0 };
  });
}

/** Everything on the CMS's Overview page. App users only: admins and deleted accounts are not counted. */
export async function overview(now = new Date()) {
  const users = { deletedAt: null, role: "USER" as const };
  const since30 = new Date(now.getTime() - 31 * DAY_MS);
  const [totalUsers, trial, vipActive, lifetime, expired, google, activeDevices7d, paidOrders, revenue, signups, paid, referrers] =
    await Promise.all([
      prisma.user.count({ where: users }),
      prisma.user.count({ where: { ...users, license: { vip: false, lifetime: false, expiresAt: { gt: now } } } }),
      prisma.user.count({ where: { ...users, license: { vip: true, lifetime: false, expiresAt: { gt: now } } } }),
      prisma.user.count({ where: { ...users, license: { lifetime: true } } }),
      prisma.user.count({ where: { ...users, license: { lifetime: false, expiresAt: { lte: now } } } }),
      prisma.user.count({ where: { ...users, googleSub: { not: null } } }),
      prisma.device.count({ where: { revokedAt: null, lastSeen: { gt: new Date(now.getTime() - 7 * DAY_MS) }, user: users } }),
      prisma.order.count({ where: { status: "PAID" } }),
      prisma.order.groupBy({ by: ["currency"], where: { status: "PAID" }, _sum: { amount: true }, orderBy: { currency: "asc" } }),
      prisma.$queryRaw<{ d: string; c: bigint }[]>`
        SELECT to_char("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${STATS_TZ}, 'YYYY-MM-DD') AS d, count(*) AS c
        FROM "User" WHERE "deletedAt" IS NULL AND role = 'USER' AND "createdAt" > ${since30} GROUP BY d`,
      prisma.$queryRaw<{ d: string; c: bigint }[]>`
        SELECT to_char("paidAt" AT TIME ZONE 'UTC' AT TIME ZONE ${STATS_TZ}, 'YYYY-MM-DD') AS d, count(*) AS c
        FROM "Order" WHERE status = 'PAID' AND "paidAt" > ${since30} GROUP BY d`,
      prisma.user.groupBy({
        by: ["referredById"], where: { ...users, referredById: { not: null } }, _count: { _all: true },
        orderBy: { _count: { referredById: "desc" } }, take: 5,
      }),
    ]);
  const signupsByDay = series(signups, 30, now);
  const sum = (days: number) => signupsByDay.slice(-days).reduce((a, d) => a + d.count, 0);
  const referrerEmails = new Map(
    (await prisma.user.findMany({ where: { id: { in: referrers.map((r) => r.referredById!) } } })).map((u) => [u.id, u.email]),
  );
  const [countries, usersByCountry, revenueByCountry] = await Promise.all([
    prisma.country.findMany({ orderBy: [{ sort: "asc" }, { code: "asc" }] }),
    prisma.user.groupBy({ by: ["country"], where: users, _count: { _all: true } }),
    prisma.order.groupBy({ by: ["country", "currency"], where: { status: "PAID" }, _sum: { amount: true } }),
  ]);
  const byCountry = countries.map((c) => ({
    active: c.active,
    country: c.code,
    name: c.name,
    users: usersByCountry.find((u) => u.country === c.code)?._count._all ?? 0,
    revenue: revenueByCountry.filter((r) => r.country === c.code).map((r) => ({ currency: r.currency, amount: Number(r._sum.amount ?? 0) })),
  }));
  return {
    // Switched-off countries only while they still have users or money
    byCountry: byCountry.filter((c) => c.active || c.users > 0 || c.revenue.length > 0).map(({ active: _, ...rest }) => rest),
    totalUsers, newToday: sum(1), new7d: sum(7), new30d: sum(30),
    trial, vipActive, lifetime, expired, activeDevices7d, paidOrders,
    revenue: revenue.map((r) => ({ currency: r.currency, amount: Number(r._sum.amount ?? 0) })),
    signupsByDay,
    paidByDay: series(paid, 30, now),
    byMethod: { email: totalUsers - google, google },
    topReferrers: referrers.map((r) => ({ email: referrerEmails.get(r.referredById!) ?? "?", count: r._count._all })),
  };
}

export type Overview = Awaited<ReturnType<typeof overview>>;
