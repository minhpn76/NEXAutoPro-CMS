import { beforeEach, expect, test, vi } from "vitest";
import { prisma } from "@/lib/db";
import { call, registerVerified } from "./helpers";
import { verifyGoogleIdToken } from "@/lib/auth/google";
import { POST as google } from "@/app/api/v1/auth/google/route";

vi.mock("@/lib/auth/google", () => ({ verifyGoogleIdToken: vi.fn() }));
const verifier = vi.mocked(verifyGoogleIdToken);
const DAY = 86_400_000;

beforeEach(() => verifier.mockReset());

test("a new Google user gets an account and a 30-day trial", async () => {
  verifier.mockResolvedValue({ sub: "g-1", email: "Minh@Gmail.com", emailVerified: true, name: "Minh" });
  const res = await call(google, { body: { idToken: "tok" } });
  expect(res.status).toBe(200);
  expect(res.json.account.email).toBe("minh@gmail.com");
  expect(Math.abs(res.json.account.expiresAt - (Date.now() + 30 * DAY))).toBeLessThan(60_000);
  const user = await prisma.user.findUniqueOrThrow({ where: { email: "minh@gmail.com" } });
  expect(user.googleSub).toBe("g-1");
  expect(user.emailVerifiedAt).not.toBeNull();
  expect(user.passwordHash).toBeNull();
  expect(user.displayName).toBe("Minh");
});

test("the same Google account signs in to the same user", async () => {
  verifier.mockResolvedValue({ sub: "g-1", email: "minh@gmail.com", emailVerified: true });
  await call(google, { body: { idToken: "tok" } });
  await call(google, { body: { idToken: "tok" } });
  expect(await prisma.user.count()).toBe(1);
});

test("a Google e-mail equal to an e-mail account joins that account", async () => {
  await registerVerified("minh@gmail.com");
  verifier.mockResolvedValue({ sub: "g-9", email: "minh@gmail.com", emailVerified: true });
  expect((await call(google, { body: { idToken: "tok" } })).status).toBe(200);
  expect(await prisma.user.count()).toBe(1);
  expect((await prisma.user.findFirstOrThrow()).googleSub).toBe("g-9");
});

test("an unverified Google e-mail is refused", async () => {
  verifier.mockResolvedValue({ sub: "g-2", email: "x@gmail.com", emailVerified: false });
  const res = await call(google, { body: { idToken: "tok" } });
  expect(res.status).toBe(401);
  expect(res.json).toEqual({ error: "google_rejected" });
});
