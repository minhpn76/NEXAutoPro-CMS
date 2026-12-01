import { expect, test } from "vitest";
import { prisma } from "@/lib/db";
import { saveCountry } from "@/lib/admin/countries";
import { listUsers, setUserCountry } from "@/lib/admin/users";
import { overview } from "@/lib/stats";
import { registerVerified } from "./helpers";

const LA = { code: "LA", name: "ລາວ", currency: "LAK" as const, active: true, sort: 2 };

test("one default country: making Laos default clears Thailand", async () => {
  await saveCountry("admin-1", { ...LA, isDefault: true });
  const defaults = await prisma.country.findMany({ where: { isDefault: true } });
  expect(defaults.map((c) => c.code)).toEqual(["LA"]);
  expect(await prisma.auditLog.count({ where: { action: "country.save", target: "LA" } })).toBe(1);
});

test("the default country cannot be switched off; codes are two capitals", async () => {
  await expect(saveCountry("admin-1", { code: "TH", name: "ประเทศไทย", currency: "THB", active: false, isDefault: true, sort: 1 }))
    .rejects.toThrow("Nước mặc định phải đang bật");
  await expect(saveCountry("admin-1", { ...LA, code: "lao", isDefault: false })).rejects.toThrow();
});

test("a new country can be added and priced", async () => {
  await saveCountry("admin-1", { code: "KH", name: "កម្ពុជា", currency: "USD", active: true, isDefault: false, sort: 4 });
  expect((await prisma.country.findUniqueOrThrow({ where: { code: "KH" } })).currency).toBe("USD");
});

test("an admin can move a user to another country; users filter by country", async () => {
  await registerVerified("a@b.co", "secret1", "d1");
  await registerVerified("b@b.co", "secret1", "d2");
  const a = await prisma.user.findUniqueOrThrow({ where: { email: "a@b.co" } });
  await setUserCountry("admin-1", a.id, "LA");
  expect((await listUsers({ country: "LA" })).rows.map((u) => u.email)).toEqual(["a@b.co"]);
  expect(await prisma.auditLog.count({ where: { action: "user.country", target: a.id } })).toBe(1);
  await expect(setUserCountry("admin-1", a.id, "XX")).rejects.toThrow("country_invalid");
});

test("overview counts users and revenue per country", async () => {
  await registerVerified("a@b.co", "secret1", "d1");
  const a = await prisma.user.findUniqueOrThrow({ where: { email: "a@b.co" } });
  await prisma.user.update({ where: { id: a.id }, data: { country: "TH" } });
  const month = await prisma.plan.findUniqueOrThrow({ where: { code: "month" } });
  await prisma.order.create({ data: { userId: a.id, planId: month.id, country: "TH", currency: "THB", amount: 99n, status: "PAID", paidAt: new Date(), expiresAt: new Date() } });
  const o = await overview();
  expect(o.byCountry).toEqual(expect.arrayContaining([
    { country: "TH", name: "ประเทศไทย", users: 1, revenue: [{ currency: "THB", amount: 99 }] },
    { country: "LA", name: "ລາວ", users: 0, revenue: [] },
  ]));
});
