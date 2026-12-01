import type { Prisma } from "@/generated/prisma/client";
import { prisma, type Db } from "./db";

/** One line in the CMS's audit log: who did what to which record. [actorId] null = the system or the user's app. */
export const audit = (actorId: string | null, action: string, target: string, data: Prisma.InputJsonValue = {}, db: Db = prisma) =>
  db.auditLog.create({ data: { actorId, action, target, data } });
