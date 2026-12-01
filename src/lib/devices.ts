import { prisma } from "./db";
import { ApiError } from "./http";

export const MAX_DEVICES = 2;

export interface DeviceInfo {
  deviceId: string;
  appVersion?: string;
  /** The app's guess from the SIM (ISO code), for new accounts */
  country?: string;
}

/** The device row for a sign-in: a known device is just touched; a new one needs a free place (2 per account). */
export async function attachDevice(userId: string, info: DeviceInfo) {
  const existing = await prisma.device.findUnique({ where: { userId_androidIdHash: { userId, androidIdHash: info.deviceId } } });
  if (existing && !existing.revokedAt) {
    return prisma.device.update({ where: { id: existing.id }, data: { lastSeen: new Date(), appVersion: info.appVersion } });
  }
  const active = await prisma.device.count({ where: { userId, revokedAt: null } });
  if (active >= MAX_DEVICES) throw new ApiError("device_limit", 409);
  if (existing) {
    return prisma.device.update({ where: { id: existing.id }, data: { revokedAt: null, lastSeen: new Date(), appVersion: info.appVersion } });
  }
  return prisma.device.create({ data: { userId, androidIdHash: info.deviceId, appVersion: info.appVersion } });
}

/** Takes a device off the account and ends its sessions. */
export async function revokeDevice(userId: string, deviceId: string) {
  const device = await prisma.device.findFirst({ where: { id: deviceId, userId, revokedAt: null } });
  if (!device) throw new ApiError("device_not_found", 404);
  const now = new Date();
  await prisma.$transaction([
    prisma.device.update({ where: { id: device.id }, data: { revokedAt: now } }),
    prisma.session.updateMany({ where: { userId, deviceId: device.id, revokedAt: null }, data: { revokedAt: now } }),
  ]);
}

export async function listDevices(userId: string, currentDeviceId: string) {
  const rows = await prisma.device.findMany({ where: { userId, revokedAt: null }, orderBy: { firstSeen: "asc" } });
  return rows.map((d) => ({
    id: d.id, model: d.model, appVersion: d.appVersion, firstSeen: d.firstSeen.getTime(), lastSeen: d.lastSeen.getTime(),
    current: d.id === currentDeviceId,
  }));
}
