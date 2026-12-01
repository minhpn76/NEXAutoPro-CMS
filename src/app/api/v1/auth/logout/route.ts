import { noContent, route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db";

export const POST = route(async (req) => {
  const { sessionId } = await requireUser(req);
  await prisma.session.update({ where: { id: sessionId }, data: { revokedAt: new Date() } });
  return noContent();
});
