import { afterEach, expect, test, vi } from "vitest";
import { prisma } from "@/lib/db";
import { cancelOrder, markPaid, refundOrder } from "@/lib/billing";
import { createCodes } from "@/lib/codes";
import { call, registerVerified } from "./helpers";
import { GET as plans } from "@/app/api/v1/plans/route";
import { POST as createOrder } from "@/app/api/v1/orders/route";
import { GET as orderStatus } from "@/app/api/v1/orders/[id]/route";
import { POST as mockPay } from "@/app/api/v1/orders/[id]/mock-pay/route";
import { POST as activate } from "@/app/api/v1/license/activate/route";
import { GET as referral } from "@/app/api/v1/referral/route";
import { POST as applyReferral } from "@/app/api/v1/referral/apply/route";
import { POST as login } from "@/app/api/v1/auth/login/route";

const DAY = 86_400_000;
afterEach(() => vi.unstubAllEnvs());

const licenseOf = async (email: string) =>
  prisma.license.findFirstOrThrow({ where: { user: { email } } });
const monthId = async () => (await prisma.plan.findUniqueOrThrow({ where: { code: "month" } })).id;
const orderFor = async (token: string, country = "TH") =>
  (await call(createOrder, { token, body: { planId: await monthId(), country } })).json;

test("plans in the country's currency and the caller's language", async () => {
  const res = await call(plans, { method: "GET", query: "?country=TH", locale: "vi" });
  expect(res.status).toBe(200);
  expect(res.json).toHaveLength(3);
  expect(res.json[0]).toEqual({ id: await monthId(), name: "1 tháng", days: 30, price: { amount: 99, currency: "THB" } });
  await prisma.planPrice.deleteMany({ where: { countryCode: "LA" } });
  expect((await call(plans, { method: "GET", query: "?country=LA", locale: "lo" })).json).toEqual([]);
});

test("a plan without a price in that country cannot be ordered", async () => {
  const auth = await registerVerified("a@b.co");
  await prisma.planPrice.deleteMany({ where: { countryCode: "LA" } });
  const res = await call(createOrder, { token: auth.accessToken, body: { planId: await monthId(), country: "LA" } });
  expect(res.json).toEqual({ error: "plan_unavailable" });
});

test("mock payment adds the plan's days once, even when paid twice at the same time", async () => {
  const auth = await registerVerified("a@b.co");
  const before = (await licenseOf("a@b.co")).expiresAt!.getTime();
  const order = await orderFor(auth.accessToken);
  expect(order).toMatchObject({ amount: 99, currency: "THB", status: "pending" });
  await Promise.all([markPaid(order.id), markPaid(order.id)]);
  const res = await call(mockPay, { token: auth.accessToken, params: { id: order.id } });
  expect(res.status).toBe(200);
  expect((await call(orderStatus, { method: "GET", token: auth.accessToken, params: { id: order.id } })).json).toEqual({ status: "paid" });
  const after = await licenseOf("a@b.co");
  expect(Math.abs(after.expiresAt!.getTime() - (before + 30 * DAY))).toBeLessThan(60_000);
  expect(after.vip).toBe(true);
});

test("mock-pay does not exist when PAYMENTS_MOCK is off", async () => {
  const auth = await registerVerified("a@b.co");
  const order = await orderFor(auth.accessToken);
  vi.stubEnv("PAYMENTS_MOCK", "false");
  expect((await call(mockPay, { token: auth.accessToken, params: { id: order.id } })).status).toBe(404);
});

test("someone else's order is not found", async () => {
  const a = await registerVerified("a@b.co", "secret1", "dev-a");
  const b = await registerVerified("b@b.co", "secret1", "dev-b");
  const order = await orderFor(a.accessToken);
  const res = await call(orderStatus, { method: "GET", token: b.accessToken, params: { id: order.id } });
  expect(res.status).toBe(404);
  expect(res.json).toEqual({ error: "order_not_found" });
});

test("refund takes the days back; cancel only applies to pending orders", async () => {
  const auth = await registerVerified("a@b.co");
  const before = await licenseOf("a@b.co");
  const order = await orderFor(auth.accessToken);
  await markPaid(order.id);
  await refundOrder(order.id, "admin");
  const after = await licenseOf("a@b.co");
  expect(after.expiresAt!.getTime()).toBeCloseTo(before.expiresAt!.getTime(), -4);
  expect(after.vip).toBe(false);
  const pending = await orderFor(auth.accessToken);
  await cancelOrder(pending.id, "admin");
  expect((await prisma.order.findUniqueOrThrow({ where: { id: pending.id } })).status).toBe("CANCELLED");
});

test("activation codes: unique, add their days once, refuse when used or revoked", async () => {
  const admin = await registerVerified("admin@b.co", "secret1", "dev-admin");
  const adminId = (await prisma.user.findUniqueOrThrow({ where: { email: "admin@b.co" } })).id;
  const codes = await createCodes(adminId, { days: 365, count: 3 });
  expect(new Set(codes).size).toBe(3);
  for (const c of codes) expect(c).toMatch(/^NEX-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/);

  const auth = await registerVerified("a@b.co");
  const before = (await licenseOf("a@b.co")).expiresAt!.getTime();
  const ok = await call(activate, { token: auth.accessToken, body: { code: codes[0].toLowerCase() } });
  expect(ok.status).toBe(200);
  expect(Math.abs(ok.json.account.expiresAt - (before + 365 * DAY))).toBeLessThan(60_000);
  expect((await call(activate, { token: auth.accessToken, body: { code: codes[0] } })).json).toEqual({ error: "code_used" });
  expect((await call(activate, { token: auth.accessToken, body: { code: "NEX-AAAA-AAAA" } })).json).toEqual({ error: "code_invalid" });
  await prisma.activationCode.update({ where: { code: codes[1] }, data: { revokedAt: new Date() } });
  expect((await call(activate, { token: admin.accessToken, body: { code: codes[1] } })).json).toEqual({ error: "code_revoked" });
});

test("referrals: once, not own, not VIP, not from the same device; referrer gets 30 %", async () => {
  const a = await registerVerified("a@b.co", "secret1", "dev-a");
  const b = await registerVerified("b@b.co", "secret1", "dev-b");
  const aCode = a.account.referralCode as string;

  expect((await call(applyReferral, { token: a.accessToken, body: { code: aCode } })).json).toEqual({ error: "referral_own" });
  expect((await call(applyReferral, { token: b.accessToken, body: { code: "ZZZZZZZ" } })).json).toEqual({ error: "referral_invalid" });
  const applied = await call(applyReferral, { token: b.accessToken, body: { code: aCode.toLowerCase() } });
  expect(applied.status).toBe(200);
  expect(applied.json.account.referredBy).toBe(aCode);
  expect((await call(applyReferral, { token: b.accessToken, body: { code: aCode } })).json).toEqual({ error: "referral_used" });

  const aBefore = (await licenseOf("a@b.co")).expiresAt!.getTime();
  await markPaid((await orderFor(b.accessToken)).id);
  expect(Math.abs((await licenseOf("a@b.co")).expiresAt!.getTime() - (aBefore + 9 * DAY))).toBeLessThan(60_000);
  const stats = await call(referral, { method: "GET", token: a.accessToken });
  expect(stats.json).toEqual({ code: aCode, referred: 1, daysEarned: 9 });

  // b is VIP now
  const c = await registerVerified("c@b.co", "secret1", "dev-c");
  expect((await call(applyReferral, { token: b.accessToken, body: { code: c.account.referralCode } })).json).toEqual({ error: "referral_vip" });

  // d signs in on a device a has used
  await registerVerified("d@b.co", "secret1", "dev-d");
  const dOnA = await call(login, { body: { email: "d@b.co", password: "secret1" }, deviceId: "dev-a" });
  expect((await call(applyReferral, { token: dOnA.json.accessToken, body: { code: aCode } })).json).toEqual({ error: "referral_same_device" });
});
