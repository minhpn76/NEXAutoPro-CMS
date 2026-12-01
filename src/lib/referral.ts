import type { RewardSource } from "@/generated/prisma/client";
import { prisma, type Db } from "./db";
import { ApiError } from "./http";
import { grantDays } from "./license";

export const REFERRAL_SHARE = 0.3;

/** The referrer's share of days the referee was just given (lifetime counts as a year); days, not VIP. */
export async function rewardReferrer(db: Db, refereeId: string, days: number, source: RewardSource, sourceId: string) {
  const referee = await db.user.findUnique({ where: { id: refereeId } });
  if (!referee?.referredById) return;
  const award = Math.floor((days === -1 ? 365 : days) * REFERRAL_SHARE);
  if (award <= 0) return;
  await grantDays(db, referee.referredById, award, { vip: false });
  await db.referralReward.create({ data: { referrerId: referee.referredById, refereeId, source, sourceId, daysAwarded: award } });
}

/** Records who referred [userId]: once, before VIP, never oneself or an account seen on this device. */
export async function applyReferral(userId: string, deviceRowId: string, rawCode: string) {
  const code = rawCode.trim().toUpperCase();
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId }, include: { license: true } });
  if (user.license?.vip) throw new ApiError("referral_vip");
  if (user.referredById) throw new ApiError("referral_used");
  const referrer = await prisma.user.findFirst({ where: { referralCode: code, deletedAt: null } });
  if (!referrer) throw new ApiError("referral_invalid");
  if (referrer.id === userId) throw new ApiError("referral_own");
  const device = await prisma.device.findUniqueOrThrow({ where: { id: deviceRowId } });
  if (await prisma.device.count({ where: { userId: referrer.id, androidIdHash: device.androidIdHash } })) {
    throw new ApiError("referral_same_device");
  }
  await prisma.user.update({ where: { id: userId }, data: { referredById: referrer.id } });
}

export async function referralStats(userId: string) {
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  const [referred, earned] = await Promise.all([
    prisma.user.count({ where: { referredById: userId } }),
    prisma.referralReward.aggregate({ where: { referrerId: userId }, _sum: { daysAwarded: true } }),
  ]);
  return { code: user.referralCode, referred, daysEarned: earned._sum.daysAwarded ?? 0 };
}
