import { z } from "zod";
import type { OrderStatus, Prisma } from "@/generated/prisma/client";
import { prisma } from "../db";
import { CURRENCIES } from "../billing";
import { audit } from "../audit";

const name = z.string().trim().min(1, { error: "Cần tên gói cho cả 4 ngôn ngữ" });

export const planSchema = z.object({
  id: z.string().optional(),
  code: z.string().trim().regex(/^[a-z0-9_-]{2,32}$/, { error: "Mã gói: 2–32 ký tự a-z, 0-9, - hoặc _" }),
  name: z.object({ vi: name, en: name, th: name, lo: name }, { error: "Cần tên gói cho cả 4 ngôn ngữ" }),
  days: z.number().int().refine((d) => d === -1 || d > 0, { error: "Số ngày phải lớn hơn 0 (hoặc vĩnh viễn)" }),
  active: z.boolean(),
  sort: z.number().int(),
  prices: z.array(z.object({ currency: z.enum(CURRENCIES), amount: z.number().int().min(0, { error: "Giá không được âm" }) }))
    .refine((p) => new Set(p.map((x) => x.currency)).size === p.length, { error: "Mỗi loại tiền một giá" }),
});

export type PlanInput = z.input<typeof planSchema>;

/** Creates or updates a plan; its prices are replaced by [input.prices]. */
export async function savePlan(adminId: string, input: PlanInput) {
  const p = planSchema.parse(input);
  const data = { code: p.code, name: p.name, days: p.days, active: p.active, sort: p.sort };
  const prices = p.prices.map((x) => ({ currency: x.currency, amount: BigInt(x.amount) }));
  const plan = await prisma.$transaction(async (tx) => {
    const saved = p.id ? await tx.plan.update({ where: { id: p.id }, data }) : await tx.plan.create({ data });
    await tx.planPrice.deleteMany({ where: { planId: saved.id } });
    if (prices.length) await tx.planPrice.createMany({ data: prices.map((x) => ({ ...x, planId: saved.id })) });
    return saved;
  });
  await audit(adminId, "plan.save", plan.id, { code: p.code, days: p.days, active: p.active, prices: p.prices });
  return plan;
}

export const allPlans = () => prisma.plan.findMany({ include: { prices: true, _count: { select: { orders: true } } }, orderBy: { sort: "asc" } });

export async function listOrders({ status, page = 1, pageSize = 25 }: { status?: OrderStatus; page?: number; pageSize?: number }) {
  const where: Prisma.OrderWhereInput = status ? { status } : {};
  const [rows, total] = await Promise.all([
    prisma.order.findMany({ where, include: { plan: true, user: { select: { id: true, email: true } } }, orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.order.count({ where }),
  ]);
  return { rows, total };
}

export async function listCodes({ page = 1, pageSize = 50 }: { page?: number; pageSize?: number } = {}) {
  const [rows, total] = await Promise.all([
    prisma.activationCode.findMany({ orderBy: { createdAt: "desc" }, skip: (page - 1) * pageSize, take: pageSize }),
    prisma.activationCode.count(),
  ]);
  const users = new Map(
    (await prisma.user.findMany({ where: { id: { in: rows.flatMap((r) => (r.usedByUserId ? [r.usedByUserId] : [])) } }, select: { id: true, email: true } }))
      .map((u) => [u.id, u.email]),
  );
  return { rows: rows.map((r) => ({ ...r, usedBy: r.usedByUserId ? (users.get(r.usedByUserId) ?? r.usedByUserId) : null })), total };
}

/** Every code as CSV (newest first). */
export async function codesCsv() {
  const rows = await prisma.activationCode.findMany({ orderBy: { createdAt: "desc" } });
  const emails = new Map(
    (await prisma.user.findMany({ where: { id: { in: rows.flatMap((r) => (r.usedByUserId ? [r.usedByUserId] : [])) } }, select: { id: true, email: true } }))
      .map((u) => [u.id, u.email]),
  );
  const iso = (d: Date | null) => d?.toISOString() ?? "";
  const lines = rows.map((r) => [r.code, r.days, iso(r.createdAt), r.usedByUserId ? (emails.get(r.usedByUserId) ?? "") : "", iso(r.usedAt), iso(r.revokedAt)].join(","));
  return ["code,days,created_at,used_by,used_at,revoked_at", ...lines].join("\n") + "\n";
}
