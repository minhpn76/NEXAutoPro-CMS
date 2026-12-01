import { beforeEach, describe, expect, test } from "vitest";
import { prisma } from "@/lib/db";
import { mailer } from "@/lib/mail";
import { resetRateLimits } from "@/lib/ratelimit";
import { call, lastCode, registerVerified } from "./helpers";
import { POST as register } from "@/app/api/v1/auth/register/route";
import { POST as verifyOtp } from "@/app/api/v1/auth/verify-otp/route";
import { POST as resendOtp } from "@/app/api/v1/auth/resend-otp/route";
import { POST as login } from "@/app/api/v1/auth/login/route";
import { POST as refresh } from "@/app/api/v1/auth/refresh/route";
import { POST as logout } from "@/app/api/v1/auth/logout/route";
import { POST as forgot } from "@/app/api/v1/password/forgot/route";
import { POST as reset } from "@/app/api/v1/password/reset/route";
import { POST as change } from "@/app/api/v1/password/change/route";
import { DELETE as deleteAccount } from "@/app/api/v1/account/route";

const DAY = 86_400_000;

beforeEach(() => {
  mailer.outbox.length = 0;
  resetRateLimits();
});

/** Moves the latest OTP of [email] back in time (expiry and resend checks read these). */
async function ageOtp(email: string, ms: number) {
  const otp = await prisma.emailOtp.findFirstOrThrow({ where: { email }, orderBy: { createdAt: "desc" } });
  await prisma.emailOtp.update({
    where: { id: otp.id },
    data: { createdAt: new Date(otp.createdAt.getTime() - ms), expiresAt: new Date(otp.expiresAt.getTime() - ms) },
  });
}

describe("register", () => {
  test("normalises the e-mail, waits for the mailed 6-digit code", async () => {
    const res = await call(register, { body: { email: " Minh@X.com ", password: "secret1", acceptedTerms: true } });
    expect(res.status).toBe(202);
    expect(res.json).toEqual({ status: "needs_otp" });
    expect(mailer.outbox).toHaveLength(1);
    expect(mailer.outbox[0].to).toBe("minh@x.com");
    expect(lastCode("minh@x.com")).toMatch(/^\d{6}$/);
  });

  test.each([
    [{ email: "nope", password: "secret1", acceptedTerms: true }, "email_invalid"],
    [{ email: "a@b.co", password: "12345", acceptedTerms: true }, "password_short"],
    [{ email: "a@b.co", password: "secret1", acceptedTerms: false }, "accept_terms"],
  ])("rejects %o with %s", async (body, code) => {
    const res = await call(register, { body });
    expect(res.status).toBe(400);
    expect(res.json).toEqual({ error: code });
  });

  test("a verified e-mail cannot register again", async () => {
    await registerVerified("a@b.co");
    const res = await call(register, { body: { email: "A@b.co", password: "secret1", acceptedTerms: true } });
    expect(res.json).toEqual({ error: "email_taken" });
  });
});

describe("verify-otp", () => {
  test("starts a 30-day trial and returns the account", async () => {
    const auth = await registerVerified(" Minh@X.com ");
    expect(auth.accessToken).toBeTruthy();
    expect(auth.refreshToken).toBeTruthy();
    expect(auth.account.email).toBe("minh@x.com");
    expect(auth.account.vip).toBe(false);
    expect(auth.account.referralCode).toMatch(/^[A-HJ-NP-Z2-9]{7}$/);
    expect(Math.abs((auth.account.expiresAt as number) - (Date.now() + 30 * DAY))).toBeLessThan(60_000);
  });

  test("format, wrong code, too many attempts", async () => {
    await call(register, { body: { email: "a@b.co", password: "secret1", acceptedTerms: true } });
    const good = lastCode("a@b.co");
    const bad = good === "000000" ? "111111" : "000000";
    expect((await call(verifyOtp, { body: { email: "a@b.co", code: "12ab56", purpose: "register" } })).json).toEqual({ error: "otp_format" });
    expect((await call(verifyOtp, { body: { email: "a@b.co", code: bad, purpose: "register" } })).json).toEqual({ error: "otp_wrong" });
    for (let i = 0; i < 4; i++) await call(verifyOtp, { body: { email: "a@b.co", code: bad, purpose: "register" } });
    expect((await call(verifyOtp, { body: { email: "a@b.co", code: good, purpose: "register" } })).json).toEqual({ error: "too_many_attempts" });
  });

  test("an expired code is refused; a resend after 60 s works", async () => {
    await call(register, { body: { email: "a@b.co", password: "secret1", acceptedTerms: true } });
    const old = lastCode("a@b.co");
    expect((await call(resendOtp, { body: { email: "a@b.co", purpose: "register" } })).json).toEqual({ error: "rate_limited" });
    await ageOtp("a@b.co", 11 * 60_000);
    expect((await call(verifyOtp, { body: { email: "a@b.co", code: old, purpose: "register" } })).json).toEqual({ error: "otp_expired" });
    expect((await call(resendOtp, { body: { email: "a@b.co", purpose: "register" } })).status).toBe(202);
    const res = await call(verifyOtp, { body: { email: "a@b.co", code: lastCode("a@b.co"), purpose: "register" } });
    expect(res.status).toBe(200);
  });
});

describe("login", () => {
  test("e-mail case and spaces do not matter", async () => {
    await registerVerified("minh@x.com");
    const res = await call(login, { body: { email: "MINH@x.com ", password: "secret1" } });
    expect(res.status).toBe(200);
    expect(res.json.account.email).toBe("minh@x.com");
  });

  test("wrong password, unknown account, unverified account", async () => {
    await registerVerified("a@b.co");
    expect((await call(login, { body: { email: "a@b.co", password: "wrong12" } })).json).toEqual({ error: "wrong_credentials" });
    expect((await call(login, { body: { email: "x@y.co", password: "secret1" } })).json).toEqual({ error: "no_account" });
    await call(register, { body: { email: "new@b.co", password: "secret1", acceptedTerms: true } });
    const res = await call(login, { body: { email: "new@b.co", password: "secret1" } });
    expect(res.status).toBe(202);
    expect(res.json).toEqual({ status: "needs_otp" });
  });
});

describe("sessions", () => {
  test("refresh rotates; reusing an old refresh token revokes the session", async () => {
    const auth = await registerVerified("a@b.co");
    const first = await call(refresh, { body: { refreshToken: auth.refreshToken } });
    expect(first.status).toBe(200);
    expect(first.json.refreshToken).not.toBe(auth.refreshToken);
    const reuse = await call(refresh, { body: { refreshToken: auth.refreshToken } });
    expect(reuse.status).toBe(401);
    expect(reuse.json).toEqual({ error: "signed_out" });
    expect((await call(refresh, { body: { refreshToken: first.json.refreshToken } })).json).toEqual({ error: "signed_out" });
  });

  test("logout ends the session", async () => {
    const auth = await registerVerified("a@b.co");
    expect((await call(logout, { token: auth.accessToken, body: { refreshToken: auth.refreshToken } })).status).toBe(204);
    expect((await call(refresh, { body: { refreshToken: auth.refreshToken } })).json).toEqual({ error: "signed_out" });
  });
});

describe("passwords", () => {
  test("forgot always answers 202; reset with the mailed code changes the password", async () => {
    await registerVerified("a@b.co");
    expect((await call(forgot, { body: { email: "nobody@b.co" } })).status).toBe(202);
    expect((await call(forgot, { body: { email: "A@b.co" } })).status).toBe(202);
    const res = await call(reset, { body: { email: "a@b.co", code: lastCode("a@b.co"), newPassword: "newpass1" } });
    expect(res.status).toBe(204);
    expect((await call(login, { body: { email: "a@b.co", password: "newpass1" } })).status).toBe(200);
  });

  test("change needs the current password", async () => {
    const auth = await registerVerified("a@b.co");
    const bad = await call(change, { token: auth.accessToken, body: { current: "nope123", new: "newpass1" } });
    expect(bad.json).toEqual({ error: "wrong_password" });
    const ok = await call(change, { token: auth.accessToken, body: { current: "secret1", new: "newpass1" } });
    expect(ok.status).toBe(204);
  });
});

test("deleting the account signs out everywhere and frees nothing to log in with", async () => {
  const auth = await registerVerified("a@b.co");
  expect((await call(deleteAccount, { method: "DELETE", token: auth.accessToken })).status).toBe(204);
  expect((await call(login, { body: { email: "a@b.co", password: "secret1" } })).json).toEqual({ error: "no_account" });
  const user = await prisma.user.findFirstOrThrow({ where: { email: { startsWith: "deleted+" } } });
  expect(user.deletedAt).not.toBeNull();
  expect(await prisma.session.count({ where: { userId: user.id, revokedAt: null } })).toBe(0);
});

test("one address cannot register accounts without limit", async () => {
  for (let i = 0; i < 10; i++) {
    expect((await call(register, { body: { email: `u${i}@b.co`, password: "secret1", acceptedTerms: true }, ip: "9.9.9.9" })).status).toBe(202);
  }
  const res = await call(register, { body: { email: "u10@b.co", password: "secret1", acceptedTerms: true }, ip: "9.9.9.9" });
  expect(res.status).toBe(429);
  expect(res.json).toEqual({ error: "rate_limited" });
  expect((await call(register, { body: { email: "x@b.co", password: "secret1", acceptedTerms: true }, ip: "8.8.8.8" })).status).toBe(202);
});
