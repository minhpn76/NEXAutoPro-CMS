import { expect, test } from "vitest";
import { prisma } from "@/lib/db";
import { addDays, grantLifetime, listUsers, setBlocked, userDetail } from "@/lib/admin/users";
import { call, registerVerified } from "./helpers";
import { POST as refresh } from "@/app/api/v1/auth/refresh/route";

const DAY = 86_400_000;
const idOf = async (email: string) => (await prisma.user.findUniqueOrThrow({ where: { email } })).id;

test("search by e-mail ignores case; filter by licence state", async () => {
  await registerVerified("minh@x.co", "secret1", "d1");
  await registerVerified("lan@x.co", "secret1", "d2");
  await prisma.license.update({ where: { userId: await idOf("lan@x.co") }, data: { expiresAt: new Date(Date.now() - DAY) } });
  const found = await listUsers({ q: "MINH" });
  expect(found.total).toBe(1);
  expect(found.rows[0].email).toBe("minh@x.co");
  const expired = await listUsers({ status: "expired" });
  expect(expired.rows.map((r) => r.email)).toEqual(["lan@x.co"]);
  expect((await listUsers({ status: "trial" })).rows.map((r) => r.email)).toEqual(["minh@x.co"]);
});

test("adding days extends the licence and is written to the audit log", async () => {
  await registerVerified("a@x.co");
  const id = await idOf("a@x.co");
  const before = (await prisma.license.findUniqueOrThrow({ where: { userId: id } })).expiresAt!.getTime();
  await addDays("admin-1", id, 30);
  const after = (await prisma.license.findUniqueOrThrow({ where: { userId: id } })).expiresAt!.getTime();
  expect(Math.abs(after - (before + 30 * DAY))).toBeLessThan(60_000);
  expect(await prisma.auditLog.count({ where: { action: "user.add_days", target: id, actorId: "admin-1" } })).toBe(1);
  await grantLifetime("admin-1", id);
  expect((await prisma.license.findUniqueOrThrow({ where: { userId: id } })).lifetime).toBe(true);
});

test("blocking ends the user's sessions", async () => {
  const auth = await registerVerified("a@x.co");
  await setBlocked("admin-1", await idOf("a@x.co"), true);
  const res = await call(refresh, { body: { refreshToken: auth.refreshToken } });
  // The app must be told why, not just signed out
  expect(res.status).toBe(403);
  expect(res.json).toEqual({ error: "account_blocked" });
  await setBlocked("admin-1", await idOf("a@x.co"), false);
  expect((await prisma.user.findUniqueOrThrow({ where: { email: "a@x.co" } })).blockedAt).toBeNull();
});

test("user detail brings licence, devices and orders", async () => {
  await registerVerified("a@x.co", "secret1", "dev-9");
  const d = await userDetail(await idOf("a@x.co"));
  expect(d.license?.vip).toBe(false);
  expect(d.devices.map((x) => x.androidIdHash)).toEqual(["dev-9"]);
  expect(d.orders).toEqual([]);
});
