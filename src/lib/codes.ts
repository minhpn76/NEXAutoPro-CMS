import { prisma } from "./db";
import { ApiError } from "./http";
import { grantDays } from "./license";
import { rewardReferrer } from "./referral";
import { audit } from "./audit";
import { randomCode } from "./auth/codes";

/** [count] new codes `PREFIX-XXXX-XXXX` worth [days] each (−1 = lifetime). */
export async function createCodes(adminId: string, { days, count, prefix = "NEX" }: { days: number; count: number; prefix?: string }) {
  const made: string[] = [];
  while (made.length < count) {
    const batch = Array.from({ length: count - made.length }, () => `${prefix.toUpperCase()}-${randomCode(4)}-${randomCode(4)}`);
    const fresh = [...new Set(batch)];
    await prisma.activationCode.createMany({ data: fresh.map((code) => ({ code, days, createdById: adminId })), skipDuplicates: true });
    const saved = await prisma.activationCode.findMany({ where: { code: { in: fresh }, createdById: adminId, usedAt: null } });
    made.push(...saved.map((c) => c.code).filter((c) => !made.includes(c)));
  }
  await audit(adminId, "codes.create", `${count} × ${days}d`, { codes: made });
  return made;
}

/** Uses a code on [userId]'s account from device row [deviceRowId]: once, unless revoked. */
export async function redeemCode(userId: string, deviceRowId: string, raw: string) {
  const code = raw.trim().toUpperCase();
  return prisma.$transaction(async (tx) => {
    const taken = await tx.activationCode.updateMany({
      where: { code, usedAt: null, revokedAt: null },
      data: { usedAt: new Date(), usedByUserId: userId, usedDeviceId: deviceRowId },
    });
    if (taken.count === 0) {
      const found = await tx.activationCode.findUnique({ where: { code } });
      throw new ApiError(!found ? "code_invalid" : found.revokedAt ? "code_revoked" : "code_used");
    }
    const { days } = await tx.activationCode.findUniqueOrThrow({ where: { code } });
    await grantDays(tx, userId, days);
    await rewardReferrer(tx, userId, days, "CODE", code);
    await audit(null, "code.redeemed", code, { userId }, tx);
  });
}

export async function revokeCode(adminId: string, code: string) {
  await prisma.activationCode.update({ where: { code }, data: { revokedAt: new Date() } });
  await audit(adminId, "code.revoked", code);
}
