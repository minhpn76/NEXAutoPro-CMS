import type { License, User } from "@/generated/prisma/client";
import { prisma } from "./db";
import { issueSession } from "./auth/tokens";

/** What the app's `Account` holds. `expiresAt` in ms, null for a lifetime licence. */
export interface AccountDto {
  email: string;
  displayName: string;
  expiresAt: number | null;
  vip: boolean;
  referralCode: string;
  referredBy: string | null;
}

export function toAccountDto(user: User & { referredBy?: User | null }, license: License | null): AccountDto {
  return {
    email: user.email,
    displayName: user.displayName,
    expiresAt: license?.lifetime ? null : (license?.expiresAt?.getTime() ?? 0),
    vip: license?.vip ?? false,
    referralCode: user.referralCode,
    referredBy: user.referredBy?.referralCode ?? null,
  };
}

export async function accountOf(userId: string): Promise<AccountDto> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { license: true, referredBy: true } });
  return toAccountDto(user, user.license);
}

/** The answer to every sign-in: a new session and the account. */
export async function authResponse(userId: string, deviceId: string) {
  const tokens = await issueSession(userId, deviceId);
  return { ...tokens, account: await accountOf(userId) };
}
