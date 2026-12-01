import type { Db } from "./db";

export const DAY_MS = 86_400_000;
export const TRIAL_DAYS = 30;

/** A new account's 30-day trial, counted from the e-mail being verified (or the first Google sign-in). */
export async function startTrial(db: Db, userId: string) {
  const now = new Date();
  return db.license.upsert({
    where: { userId },
    update: {},
    create: { userId, trialStartedAt: now, expiresAt: new Date(now.getTime() + TRIAL_DAYS * DAY_MS) },
  });
}
