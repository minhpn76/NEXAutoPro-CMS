import { importPKCS8, SignJWT } from "jose";
import type { License } from "@/generated/prisma/client";
import type { Db } from "./db";

export const DAY_MS = 86_400_000;
export const TRIAL_DAYS = 30;
/** A licence token is good for a week at most; the app renews it when online. */
const TOKEN_MAX_MS = 7 * DAY_MS;

/** A new account's 30-day trial, counted from the e-mail being verified (or the first Google sign-in). */
export async function startTrial(db: Db, userId: string) {
  const now = new Date();
  return db.license.upsert({
    where: { userId },
    update: {},
    create: { userId, trialStartedAt: now, expiresAt: new Date(now.getTime() + TRIAL_DAYS * DAY_MS) },
  });
}

/**
 * What a payment or a code does: adds [days] to what is left (or to now), −1 = lifetime; the account becomes VIP.
 * [vip] false: days without VIP (a referral reward).
 */
export async function grantDays(db: Db, userId: string, days: number, { vip = true } = {}): Promise<License> {
  const current = await db.license.findUnique({ where: { userId } });
  if (days === -1 || current?.lifetime) {
    return db.license.upsert({
      where: { userId },
      update: { lifetime: true, expiresAt: null, ...(vip && { vip }) },
      create: { userId, lifetime: true, vip },
    });
  }
  const base = Math.max(Date.now(), current?.expiresAt?.getTime() ?? 0);
  const expiresAt = new Date(base + days * DAY_MS);
  return db.license.upsert({ where: { userId }, update: { expiresAt, ...(vip && { vip }) }, create: { userId, expiresAt, vip } });
}

let privateKey: CryptoKey | undefined;

/**
 * The signed licence the app keeps to check offline (in the car, often without network): Ed25519, bound to the
 * device, valid until the licence ends or a week from now, whichever is first.
 */
export async function signLicenseToken(userId: string, license: License | null, deviceId: string) {
  privateKey ??= await importPKCS8((process.env.LICENSE_PRIVATE_KEY ?? "").replace(/\\n/g, "\n"), "EdDSA");
  const now = Date.now();
  const end = license?.lifetime ? now + TOKEN_MAX_MS : Math.min(license?.expiresAt?.getTime() ?? now, now + TOKEN_MAX_MS);
  return new SignJWT({ deviceId, vip: license?.vip ?? false, lifetime: license?.lifetime ?? false })
    .setProtectedHeader({ alg: "EdDSA" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(Math.floor(end / 1000))
    .sign(privateKey);
}
