import { expect, test } from "vitest";
import { prisma } from "@/lib/db";
import { overview } from "@/lib/stats";
import { adminSignIn, verifyAdminCookie } from "@/lib/admin/session";
import { hashPassword } from "@/lib/auth/password";

const DAY = 86_400_000;
let n = 0;

async function user(email: string, license: { expiresAt?: Date | null; vip?: boolean; lifetime?: boolean } | null, extra: object = {}) {
  return prisma.user.create({
    data: {
      email, displayName: email, referralCode: `CODE${n++}`, emailVerifiedAt: new Date(), ...extra,
      ...(license && { license: { create: { expiresAt: license.expiresAt ?? null, vip: license.vip ?? false, lifetime: license.lifetime ?? false } } }),
    },
  });
}

test("overview counts users by licence state, revenue by currency, sign-up method", async () => {
  const now = Date.now();
  const t1 = await user("t1@x.co", { expiresAt: new Date(now + 10 * DAY) });
  await user("t2@x.co", { expiresAt: new Date(now + 20 * DAY) }, { googleSub: "g1", createdAt: new Date(now - 10 * DAY) });
  await user("v1@x.co", { expiresAt: new Date(now + 300 * DAY), vip: true }, { referredById: t1.id, createdAt: new Date(now - 40 * DAY) });
  await user("l1@x.co", { lifetime: true, vip: true });
  await user("e1@x.co", { expiresAt: new Date(now - DAY) });
  await user("gone@x.co", { expiresAt: new Date(now + DAY) }, { deletedAt: new Date() });
  const month = await prisma.plan.findUniqueOrThrow({ where: { code: "month" } });
  const year = await prisma.plan.findUniqueOrThrow({ where: { code: "year" } });
  for (const [plan, amount] of [[month, 59000n], [year, 399000n]] as const) {
    await prisma.order.create({ data: { userId: t1.id, planId: plan.id, country: "VN", currency: "VND", amount, status: "PAID", paidAt: new Date(), expiresAt: new Date() } });
  }
  await prisma.order.create({ data: { userId: t1.id, planId: month.id, country: "VN", currency: "VND", amount: 59000n, expiresAt: new Date() } });
  await prisma.device.create({ data: { userId: t1.id, androidIdHash: "d1" } });

  const o = await overview();
  expect(o).toMatchObject({
    totalUsers: 5, newToday: 3, new7d: 3, new30d: 4,
    trial: 2, vipActive: 1, lifetime: 1, expired: 1,
    activeDevices7d: 1, paidOrders: 2,
    revenue: [{ currency: "VND", amount: 458000 }],
    byMethod: { email: 4, google: 1 },
    topReferrers: [{ email: "t1@x.co", count: 1 }],
  });
  expect(o.signupsByDay).toHaveLength(30);
  expect(o.signupsByDay.at(-1)!.count).toBe(3);
  expect(o.paidByDay.at(-1)!.count).toBe(2);
});

test("only admins get a CMS session", async () => {
  await prisma.user.create({ data: { email: "u@x.co", displayName: "u", referralCode: "U1", passwordHash: await hashPassword("secret1") } });
  await prisma.user.create({ data: { email: "a@x.co", displayName: "a", referralCode: "A1", role: "ADMIN", passwordHash: await hashPassword("secret1") } });
  await expect(adminSignIn("u@x.co", "secret1", "ip")).rejects.toThrow("wrong_credentials");
  await expect(adminSignIn("a@x.co", "nope123", "ip")).rejects.toThrow("wrong_credentials");
  const cookie = await adminSignIn(" A@x.co ", "secret1", "ip");
  expect((await verifyAdminCookie(cookie))?.email).toBe("a@x.co");
  expect(await verifyAdminCookie("garbage")).toBeNull();
});
