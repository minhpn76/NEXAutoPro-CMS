import type { License, User } from "@/generated/prisma/client";
import { prisma } from "./db";
import { issueSession } from "./auth/tokens";
import { attachDevice, type DeviceInfo } from "./devices";
import { signLicenseToken } from "./license";

/** What the app's `Account` holds. `expiresAt` in ms, null for a lifetime licence. */
export interface AccountDto {
  email: string;
  displayName: string;
  expiresAt: number | null;
  vip: boolean;
  referralCode: string;
  referredBy: string | null;
  /** ISO code of the account's country (its default market) */
  country: string | null;
}

export function toAccountDto(user: User & { referredBy?: User | null }, license: License | null): AccountDto {
  return {
    email: user.email,
    displayName: user.displayName,
    expiresAt: license?.lifetime ? null : (license?.expiresAt?.getTime() ?? 0),
    vip: license?.vip ?? false,
    referralCode: user.referralCode,
    referredBy: user.referredBy?.referralCode ?? null,
    country: user.country,
  };
}

export async function accountOf(userId: string): Promise<AccountDto> {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { license: true, referredBy: true } });
  return toAccountDto(user, user.license);
}

/** The account plus a fresh licence token for the device with row id [deviceRowId]. */
export async function licenseBundle(userId: string, deviceRowId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { license: true, referredBy: true } });
  const device = await prisma.device.findUniqueOrThrow({ where: { id: deviceRowId } });
  return { account: toAccountDto(user, user.license), licenseToken: await signLicenseToken(userId, user.license, device.androidIdHash) };
}

/** The answer to every sign-in: the device takes its place, a new session, the account and its licence token. */
export async function authResponse(userId: string, info: DeviceInfo) {
  const device = await attachDevice(userId, info);
  const tokens = await issueSession(userId, device.id);
  return { ...tokens, ...(await licenseBundle(userId, device.id)) };
}
