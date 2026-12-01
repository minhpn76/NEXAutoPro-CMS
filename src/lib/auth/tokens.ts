import { createHash, randomBytes } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";
import { prisma } from "../db";
import { ApiError } from "../http";

const ACCESS_TTL = "15m";
const REFRESH_DAYS = 60;
const secret = () => new TextEncoder().encode(process.env.JWT_SECRET);

export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

async function accessToken(userId: string, sessionId: string, deviceId: string) {
  return new SignJWT({ sid: sessionId, did: deviceId })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(ACCESS_TTL)
    .sign(secret());
}

/** A new session on [deviceId]: short access JWT + long random refresh token (only its hash is stored). */
export async function issueSession(userId: string, deviceId: string) {
  const refreshToken = randomBytes(32).toString("base64url");
  const session = await prisma.session.create({ data: { userId, deviceId, refreshHash: sha256(refreshToken) } });
  return { accessToken: await accessToken(userId, session.id, deviceId), refreshToken };
}

/**
 * Swaps a refresh token for a new pair. The old token stays known as `previousHash`: if it comes back, someone else
 * holds a copy, so the session is revoked.
 */
export async function rotateRefresh(token: string) {
  const hash = sha256(token);
  const session = await prisma.session.findUnique({ where: { refreshHash: hash }, include: { user: true } });
  if (!session) {
    await prisma.session.updateMany({ where: { previousHash: hash, revokedAt: null }, data: { revokedAt: new Date() } });
    throw new ApiError("signed_out", 401);
  }
  // Blocked first: blocking also revokes the sessions, and the app should say why it was signed out
  if (session.user.blockedAt && !session.user.deletedAt) throw new ApiError("account_blocked", 403);
  if (session.revokedAt || session.createdAt.getTime() < Date.now() - REFRESH_DAYS * 86_400_000 || session.user.deletedAt) {
    throw new ApiError("signed_out", 401);
  }
  const refreshToken = randomBytes(32).toString("base64url");
  await prisma.session.update({
    where: { id: session.id },
    data: { refreshHash: sha256(refreshToken), previousHash: hash, lastUsedAt: new Date() },
  });
  return { accessToken: await accessToken(session.userId, session.id, session.deviceId), refreshToken, userId: session.userId, deviceId: session.deviceId };
}

export async function verifyAccess(token: string): Promise<{ userId: string; sessionId: string; deviceId: string }> {
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    return { userId: payload.sub!, sessionId: payload.sid as string, deviceId: payload.did as string };
  } catch {
    throw new ApiError("signed_out", 401);
  }
}

export const revokeSessions = (userId: string) =>
  prisma.session.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } });
