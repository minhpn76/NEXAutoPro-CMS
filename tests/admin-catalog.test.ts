import { expect, test, vi } from "vitest";
import { prisma } from "@/lib/db";
import { listPlans } from "@/lib/billing";
import { createCodes, redeemCode, revokeCode } from "@/lib/codes";
import { listOrders, savePlan } from "@/lib/admin/plans";
import { adminSignIn } from "@/lib/admin/session";
import { hashPassword } from "@/lib/auth/password";
import { registerVerified } from "./helpers";

// The CSV route reads the admin cookie through next/headers, which has no request outside Next
const jar = vi.hoisted(() => ({ cookie: undefined as string | undefined }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => (jar.cookie ? { value: jar.cookie } : undefined) }) }));

const NAMES = { vi: "1 tuần", en: "1 week", th: "1 สัปดาห์", lo: "1 ອາທິດ" };

test("a plan priced in Thailand is offered there, in baht and Thai", async () => {
  await savePlan("admin-1", { code: "week", name: NAMES, days: 7, active: true, sort: 0, prices: [{ country: "TH", amount: 99 }] });
  const plans = await listPlans("TH", "th");
  expect(plans).toContainEqual(expect.objectContaining({ name: "1 สัปดาห์", days: 7, price: { amount: 99, currency: "THB" } }));
  expect(await prisma.auditLog.count({ where: { action: "plan.save" } })).toBe(1);
});

test("saving replaces the prices; every language needs a name", async () => {
  const month = await prisma.plan.findUniqueOrThrow({ where: { code: "month" } });
  await savePlan("admin-1", {
    id: month.id, code: "month", name: { vi: "1 tháng", en: "1 month", th: "1 เดือน", lo: "1 ເດືອນ" }, days: 30, active: true, sort: 1,
    prices: [{ country: "LA", amount: 39000 }],
  });
  expect((await prisma.planPrice.findMany({ where: { planId: month.id } })).map((p) => p.countryCode)).toEqual(["LA"]);
  await expect(savePlan("admin-1", { code: "x", name: { ...NAMES, lo: "" }, days: 7, active: true, sort: 0, prices: [] }))
    .rejects.toThrow("Cần tên gói cho cả 4 ngôn ngữ");
  await expect(savePlan("admin-1", { code: "y", name: NAMES, days: 0, active: true, sort: 0, prices: [] })).rejects.toThrow();
});

test("a revoked code cannot be redeemed", async () => {
  await registerVerified("a@b.co");
  const user = await prisma.user.findUniqueOrThrow({ where: { email: "a@b.co" }, include: { devices: true } });
  const [code] = await createCodes(user.id, { days: 30, count: 1 });
  await revokeCode("admin-1", code);
  await expect(redeemCode(user.id, user.devices[0].id, code)).rejects.toThrow("code_revoked");
});

test("orders can be filtered by status", async () => {
  await registerVerified("a@b.co");
  const user = await prisma.user.findUniqueOrThrow({ where: { email: "a@b.co" } });
  const month = await prisma.plan.findUniqueOrThrow({ where: { code: "month" } });
  for (const status of ["PENDING", "PAID", "PAID"] as const) {
    await prisma.order.create({ data: { userId: user.id, planId: month.id, country: "TH", currency: "THB", amount: 99n, status, expiresAt: new Date() } });
  }
  expect((await listOrders({ status: "PAID" })).total).toBe(2);
  expect((await listOrders({})).total).toBe(3);
});

test("CSV export of the codes needs an admin and has the documented columns", async () => {
  const admin = await prisma.user.create({
    data: { email: "boss@x.co", displayName: "b", referralCode: "BOSS1", role: "ADMIN", passwordHash: await hashPassword("secret1") },
  });
  await createCodes(admin.id, { days: 30, count: 2 });
  const { GET } = await import("@/app/admin/(panel)/codes/export/route");
  jar.cookie = undefined;
  await expect(GET()).rejects.toThrow("NEXT_REDIRECT");
  jar.cookie = await adminSignIn("boss@x.co", "secret1", "ip");
  const res = await GET();
  expect(res.headers.get("content-type")).toContain("text/csv");
  const lines = (await res.text()).trim().split("\n");
  expect(lines[0]).toBe("code,days,created_at,used_by,used_at,revoked_at");
  expect(lines).toHaveLength(3);
});
