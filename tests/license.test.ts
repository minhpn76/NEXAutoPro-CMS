import { expect, test } from "vitest";
import { importSPKI, jwtVerify } from "jose";
import { prisma } from "@/lib/db";
import { grantDays } from "@/lib/license";
import { toAccountDto } from "@/lib/account-dto";
import { call, registerVerified } from "./helpers";
import { POST as login } from "@/app/api/v1/auth/login/route";
import { POST as refresh } from "@/app/api/v1/auth/refresh/route";
import { GET as license } from "@/app/api/v1/license/route";
import { GET as devices } from "@/app/api/v1/devices/route";
import { DELETE as removeDevice } from "@/app/api/v1/devices/[id]/route";

const DAY = 86_400_000;
const near = (a: number, b: number) => Math.abs(a - b) < 60_000;

test("sign-in returns a licence token the app can check offline", async () => {
  const auth = await registerVerified("a@b.co", "secret1", "dev-1");
  const key = await importSPKI(process.env.LICENSE_PUBLIC_KEY!.replace(/\\n/g, "\n"), "EdDSA");
  const { payload } = await jwtVerify(auth.licenseToken!, key);
  const user = await prisma.user.findUniqueOrThrow({ where: { email: "a@b.co" } });
  expect(payload.sub).toBe(user.id);
  expect(payload.deviceId).toBe("dev-1");
  expect(payload.exp! * 1000).toBeLessThanOrEqual(Date.now() + 7 * DAY + 1000);
  expect(payload.vip).toBe(false);
  expect(payload.lifetime).toBe(false);
});

test("grantDays adds to what is left, or starts from now; -1 is lifetime", async () => {
  await registerVerified("a@b.co");
  const user = await prisma.user.findUniqueOrThrow({ where: { email: "a@b.co" } });
  await prisma.license.update({ where: { userId: user.id }, data: { expiresAt: new Date(Date.now() - DAY) } });
  expect(near((await grantDays(prisma, user.id, 30)).expiresAt!.getTime(), Date.now() + 30 * DAY)).toBe(true);
  await prisma.license.update({ where: { userId: user.id }, data: { expiresAt: new Date(Date.now() + 10 * DAY) } });
  const extended = await grantDays(prisma, user.id, 30);
  expect(near(extended.expiresAt!.getTime(), Date.now() + 40 * DAY)).toBe(true);
  expect(extended.vip).toBe(true);
  const life = await grantDays(prisma, user.id, -1);
  expect(life.lifetime).toBe(true);
  expect(life.expiresAt).toBeNull();
  expect(toAccountDto(user, life).expiresAt).toBeNull();
});

test("two devices at most; removing one frees a place and ends its session", async () => {
  const first = await registerVerified("a@b.co", "secret1", "dev-1");
  const second = await call(login, { body: { email: "a@b.co", password: "secret1" }, deviceId: "dev-2" });
  expect(second.status).toBe(200);
  const third = await call(login, { body: { email: "a@b.co", password: "secret1" }, deviceId: "dev-3" });
  expect(third.status).toBe(409);
  expect(third.json).toEqual({ error: "device_limit" });

  const list = await call(devices, { method: "GET", token: second.json.accessToken });
  expect(list.json.map((d: { current: boolean }) => d.current).sort()).toEqual([false, true]);
  const dev1 = list.json.find((d: { current: boolean }) => !d.current);
  const removed = await call(removeDevice, { method: "DELETE", token: second.json.accessToken, params: { id: dev1.id } });
  expect(removed.status).toBe(204);

  expect((await call(login, { body: { email: "a@b.co", password: "secret1" }, deviceId: "dev-3" })).status).toBe(200);
  expect((await call(refresh, { body: { refreshToken: first.refreshToken } })).json).toEqual({ error: "signed_out" });
});

test("signing in again on a known device does not take a new place", async () => {
  await registerVerified("a@b.co", "secret1", "dev-1");
  await call(login, { body: { email: "a@b.co", password: "secret1" }, deviceId: "dev-2" });
  expect((await call(login, { body: { email: "a@b.co", password: "secret1" }, deviceId: "dev-1" })).status).toBe(200);
});

test("a blocked account is refused everywhere", async () => {
  const auth = await registerVerified("a@b.co");
  await prisma.user.update({ where: { email: "a@b.co" }, data: { blockedAt: new Date() } });
  const lic = await call(license, { method: "GET", token: auth.accessToken });
  expect(lic.status).toBe(403);
  expect(lic.json).toEqual({ error: "account_blocked" });
  expect((await call(login, { body: { email: "a@b.co", password: "secret1" } })).json).toEqual({ error: "account_blocked" });
});

test("GET /license returns the account and a fresh token", async () => {
  const auth = await registerVerified("a@b.co");
  const res = await call(license, { method: "GET", token: auth.accessToken });
  expect(res.status).toBe(200);
  expect(res.json.account.email).toBe("a@b.co");
  expect(res.json.licenseToken).toBeTruthy();
});

test("signing out frees the device's place", async () => {
  const { POST: logout } = await import("@/app/api/v1/auth/logout/route");
  const first = await registerVerified("a@b.co", "secret1", "dev-1");
  await call(login, { body: { email: "a@b.co", password: "secret1" }, deviceId: "dev-2" });
  expect((await call(logout, { token: first.accessToken })).status).toBe(204);
  expect((await call(login, { body: { email: "a@b.co", password: "secret1" }, deviceId: "dev-3" })).status).toBe(200);
});
