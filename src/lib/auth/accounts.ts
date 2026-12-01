import type { User } from "@/generated/prisma/client";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "../db";
import { ApiError } from "../http";
import { authResponse } from "../account-dto";
import { startTrial } from "../license";
import { newReferralCode } from "./codes";
import { checkOtp, sendOtp } from "./otp";
import { verifyGoogleIdToken } from "./google";
import { normalizeEmail } from "../fields";
import { hashPassword, verifyPassword } from "./password";
import { revokeSessions } from "./tokens";
import type { DeviceInfo } from "../devices";
import { resolveCountry } from "../countries";

/** Creates a user, retrying on the (rare) referral code collision. */
export async function createUser(data: Omit<Prisma.UserCreateInput, "referralCode">): Promise<User> {
  for (let i = 0; ; i++) {
    try {
      return await prisma.user.create({ data: { ...data, referralCode: newReferralCode() } });
    } catch (e) {
      const target = String((e as { meta?: { target?: unknown } }).meta?.target ?? "");
      if (i < 5 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002" && target.includes("referralCode")) continue;
      throw e;
    }
  }
}

const liveUser = (email: string) => prisma.user.findFirst({ where: { email, deletedAt: null } });

/** Sends a code but never fails the caller over the resend limit (the previous code is still valid). */
async function sendOtpQuietly(email: string, purpose: "REGISTER" | "RESET", locale: string) {
  try {
    await sendOtp(email, purpose, locale);
  } catch (e) {
    if (!(e instanceof ApiError && e.code === "rate_limited")) throw e;
  }
}

export async function register(email: string, password: string, acceptedTerms: boolean, locale: string, country?: string) {
  if (!acceptedTerms) throw new ApiError("accept_terms");
  const existing = await liveUser(email);
  if (existing?.emailVerifiedAt) throw new ApiError("email_taken");
  const passwordHash = await hashPassword(password);
  const countryCode = (await resolveCountry(country)).code;
  if (existing) await prisma.user.update({ where: { id: existing.id }, data: { passwordHash, locale, country: countryCode } });
  else await createUser({ email, passwordHash, locale, country: countryCode, displayName: email.split("@")[0] });
  await sendOtp(email, "REGISTER", locale);
}

export async function verifyRegistration(email: string, code: string, device: DeviceInfo) {
  await checkOtp(email, "REGISTER", code);
  const user = await liveUser(email);
  if (!user) throw new ApiError("no_account");
  if (!user.emailVerifiedAt) {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: user.id }, data: { emailVerifiedAt: new Date() } });
      await startTrial(tx, user.id);
    });
  }
  return authResponse(user.id, device);
}

export type LoginResult = { needsOtp: true } | ({ needsOtp: false } & Awaited<ReturnType<typeof authResponse>>);

export async function login(email: string, password: string, device: DeviceInfo, locale: string): Promise<LoginResult> {
  const user = await liveUser(email);
  if (!user) throw new ApiError("no_account");
  if (!user.passwordHash || !(await verifyPassword(user.passwordHash, password))) throw new ApiError("wrong_credentials");
  if (user.blockedAt) throw new ApiError("account_blocked", 403);
  if (!user.emailVerifiedAt) {
    await sendOtpQuietly(email, "REGISTER", locale);
    return { needsOtp: true };
  }
  return { needsOtp: false, ...(await authResponse(user.id, device)) };
}

/** Always quiet about whether the account exists. */
export async function forgotPassword(email: string, locale: string) {
  if (await liveUser(email)) await sendOtpQuietly(email, "RESET", locale);
}

export async function resetPassword(email: string, code: string, newPassword: string) {
  await checkOtp(email, "RESET", code);
  const user = await liveUser(email);
  if (!user) throw new ApiError("no_account");
  // A reset proves the mailbox: it also verifies an account that never finished registering
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash: await hashPassword(newPassword), emailVerifiedAt: user.emailVerifiedAt ?? new Date() },
  });
  if (!user.emailVerifiedAt) await startTrial(prisma, user.id);
  await revokeSessions(user.id);
}

export async function changePassword(user: User, current: string, next: string) {
  if (!user.passwordHash || !(await verifyPassword(user.passwordHash, current))) throw new ApiError("wrong_password");
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(next) } });
}

/** Soft delete: frees the e-mail for a new sign-up, ends every session and device. */
export async function deleteAccount(userId: string) {
  const now = new Date();
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { deletedAt: now, email: `deleted+${userId}@deleted.invalid`, googleSub: null } }),
    prisma.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } }),
    prisma.device.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } }),
  ]);
}

/**
 * Google sign-in: the same Google account → the same user; a Google e-mail already registered with a password joins
 * that account (Google has verified the address); otherwise a new account with its trial.
 */
export async function signInWithGoogle(idToken: string, device: DeviceInfo, locale: string) {
  const google = await verifyGoogleIdToken(idToken);
  if (!google.emailVerified) throw new ApiError("google_rejected", 401);
  const email = normalizeEmail(google.email);
  let user = (await prisma.user.findFirst({ where: { googleSub: google.sub, deletedAt: null } })) ?? (await liveUser(email));
  if (user?.blockedAt) throw new ApiError("account_blocked", 403);
  if (user) {
    const linked = user;
    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: linked.id },
        data: { googleSub: google.sub, emailVerifiedAt: linked.emailVerifiedAt ?? new Date() },
      });
      await startTrial(tx, linked.id);
    });
  } else {
    user = await createUser({
      email, googleSub: google.sub, emailVerifiedAt: new Date(), locale, displayName: google.name ?? email.split("@")[0],
      country: (await resolveCountry(device.country)).code,
    });
    await startTrial(prisma, user.id);
  }
  return authResponse(user.id, device);
}
