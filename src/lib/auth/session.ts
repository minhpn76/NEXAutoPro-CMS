import { prisma } from "../db";
import { ApiError } from "../http";
import { bearer } from "./request";
import { verifyAccess } from "./tokens";

/** The signed-in caller: a valid access token whose session is still open and whose account is usable. */
export async function requireUser(req: Request) {
  const { userId, sessionId, deviceId } = await verifyAccess(bearer(req));
  const session = await prisma.session.findUnique({ where: { id: sessionId }, include: { user: true } });
  if (!session || session.userId !== userId || session.user.deletedAt) throw new ApiError("signed_out", 401);
  if (session.user.blockedAt) throw new ApiError("account_blocked", 403);
  if (session.revokedAt) throw new ApiError("signed_out", 401);
  return { user: session.user, deviceId, sessionId };
}
