import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "../db";
import { grantDays } from "../license";
import { revokeDevice } from "../devices";
import { revokeSessions } from "../auth/tokens";
import { audit } from "../audit";
import { ApiError } from "../http";

export type UserStatus = "trial" | "vip" | "lifetime" | "expired" | "blocked";

function statusWhere(status: UserStatus | undefined, now: Date): Prisma.UserWhereInput {
  switch (status) {
    case "trial": return { license: { vip: false, lifetime: false, expiresAt: { gt: now } } };
    case "vip": return { license: { vip: true, lifetime: false, expiresAt: { gt: now } } };
    case "lifetime": return { license: { lifetime: true } };
    case "expired": return { license: { lifetime: false, expiresAt: { lte: now } } };
    case "blocked": return { blockedAt: { not: null } };
    default: return {};
  }
}

/** App users (not admins, not deleted), newest first, searched by e-mail. */
export async function listUsers(
  { q, status, country, page = 1, pageSize = 25 }: { q?: string; status?: UserStatus; country?: string; page?: number; pageSize?: number } = {},
) {
  const where: Prisma.UserWhereInput = {
    deletedAt: null, role: "USER",
    ...(q && { email: { contains: q.trim(), mode: "insensitive" } }),
    ...(country && { country }),
    ...statusWhere(status, new Date()),
  };
  const [rows, total] = await Promise.all([
    prisma.user.findMany({
      where, include: { license: true, _count: { select: { devices: { where: { revokedAt: null } } } } },
      orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize,
    }),
    prisma.user.count({ where }),
  ]);
  return { rows, total };
}

export async function userDetail(id: string) {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id },
    include: {
      license: true, referredBy: true,
      devices: { orderBy: { firstSeen: "asc" } },
      orders: { include: { plan: true }, orderBy: { createdAt: "desc" } },
      referrals: { select: { id: true, email: true, createdAt: true } },
    },
  });
  const rewards = await prisma.referralReward.findMany({ where: { referrerId: id }, orderBy: { createdAt: "desc" } });
  return { ...user, rewards };
}

export async function addDays(adminId: string, userId: string, days: number) {
  await grantDays(prisma, userId, days);
  await audit(adminId, "user.add_days", userId, { days });
}

export async function grantLifetime(adminId: string, userId: string) {
  await grantDays(prisma, userId, -1);
  await audit(adminId, "user.lifetime", userId);
}

/** Blocking also ends every session: the app hears `account_blocked` at its next call. */
export async function setBlocked(adminId: string, userId: string, blocked: boolean) {
  await prisma.user.update({ where: { id: userId }, data: { blockedAt: blocked ? new Date() : null } });
  if (blocked) await revokeSessions(userId);
  await audit(adminId, blocked ? "user.block" : "user.unblock", userId);
}

/** Moves a user to another market (their plans and prices); the country must exist. */
export async function setUserCountry(adminId: string, userId: string, code: string) {
  if (!(await prisma.country.findUnique({ where: { code } }))) throw new ApiError("country_invalid");
  const before = await prisma.user.update({ where: { id: userId }, data: { country: code }, select: { country: true } });
  await audit(adminId, "user.country", userId, { country: code });
  return before;
}

export async function adminRevokeDevice(adminId: string, userId: string, deviceId: string) {
  await revokeDevice(userId, deviceId);
  await audit(adminId, "device.revoke", userId, { deviceId });
}

export async function listAudit(page = 1, pageSize = 50) {
  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({ orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.auditLog.count(),
  ]);
  const actors = new Map(
    (await prisma.user.findMany({ where: { id: { in: rows.flatMap((r) => (r.actorId ? [r.actorId] : [])) } }, select: { id: true, email: true } }))
      .map((u) => [u.id, u.email]),
  );
  return { rows: rows.map((r) => ({ ...r, actor: r.actorId ? (actors.get(r.actorId) ?? r.actorId) : "app" })), total };
}
