import type { Currency } from "@/generated/prisma/client";
import { prisma } from "./db";
import { ApiError } from "./http";
import { DAY_MS, grantDays } from "./license";
import { rewardReferrer } from "./referral";
import { audit } from "./audit";
import { resolveCountry } from "./countries";

export const CURRENCIES = ["VND", "THB", "LAK", "USD"] as const;
const ORDER_LIFE_MS = 24 * 3_600_000;

type PlanName = Record<string, string>;
const nameIn = (name: unknown, locale: string) => (name as PlanName)[locale] ?? (name as PlanName).en ?? "";

/** Active plans sold in [countryCode] (an unknown or switched-off country means the default one), named in [locale]. */
export async function listPlans(countryCode: string | null | undefined, locale: string) {
  const country = await resolveCountry(countryCode);
  const plans = await prisma.plan.findMany({
    where: { active: true, prices: { some: { countryCode: country.code } } },
    include: { prices: { where: { countryCode: country.code } } },
    orderBy: { sort: "asc" },
  });
  return plans.map((p) => ({
    id: p.id, name: nameIn(p.name, locale), days: p.days, price: { amount: Number(p.prices[0].amount), currency: country.currency },
  }));
}

export const orderDto = (o: { id: string; amount: bigint; currency: Currency; country: string; status: string; expiresAt: Date }) => ({
  id: o.id, amount: Number(o.amount), currency: o.currency, country: o.country, status: o.status.toLowerCase(), expiresAt: o.expiresAt.getTime(),
});

/** An order priced in [countryCode], which must be an active country selling the plan. */
export async function createOrder(userId: string, planId: string, countryCode: string) {
  const price = await prisma.planPrice.findFirst({
    where: { planId, countryCode: countryCode.trim().toUpperCase(), plan: { active: true }, country: { active: true } },
    include: { country: true },
  });
  if (!price) throw new ApiError("plan_unavailable");
  return prisma.order.create({
    data: {
      userId, planId, country: price.countryCode, currency: price.country.currency, amount: price.amount,
      expiresAt: new Date(Date.now() + ORDER_LIFE_MS),
    },
  });
}

/** The caller's own order, else 404 (never reveals other people's orders). */
export async function ownOrder(userId: string, orderId: string) {
  const order = await prisma.order.findFirst({ where: { id: orderId, userId } });
  if (!order) throw new ApiError("order_not_found", 404);
  return order;
}

/**
 * Marks an order paid and grants its plan, once: the conditional update lets only one of two simultaneous calls
 * (double click, two admins) through; the others return the order as it is.
 */
export async function markPaid(orderId: string, adminId?: string) {
  return prisma.$transaction(async (tx) => {
    const won = await tx.order.updateMany({
      where: { id: orderId, status: "PENDING" },
      data: { status: "PAID", paidAt: new Date(), markedByAdminId: adminId ?? null },
    });
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { plan: true } });
    if (won.count === 0) return order;
    await grantDays(tx, order.userId, order.plan.days);
    await rewardReferrer(tx, order.userId, order.plan.days, "ORDER", order.id);
    await audit(adminId ?? null, "order.paid", order.id, { userId: order.userId, plan: order.plan.code }, tx);
    return order;
  });
}

export async function cancelOrder(orderId: string, adminId: string) {
  const done = await prisma.order.updateMany({ where: { id: orderId, status: "PENDING" }, data: { status: "CANCELLED" } });
  if (done.count === 0) throw new ApiError("order_not_pending");
  await audit(adminId, "order.cancelled", orderId);
}

/** Takes the plan's days back (lifetime ends); VIP stays only if another paid order or a used code backs it. */
// ponytail: the referrer keeps the reward days of a refunded order
export async function refundOrder(orderId: string, adminId: string) {
  await prisma.$transaction(async (tx) => {
    const done = await tx.order.updateMany({ where: { id: orderId, status: "PAID" }, data: { status: "REFUNDED" } });
    if (done.count === 0) throw new ApiError("order_not_paid");
    const order = await tx.order.findUniqueOrThrow({ where: { id: orderId }, include: { plan: true } });
    const license = await tx.license.findUniqueOrThrow({ where: { userId: order.userId } });
    const otherPaid = await tx.order.count({ where: { userId: order.userId, status: "PAID" } });
    const usedCode = await tx.activationCode.count({ where: { usedByUserId: order.userId } });
    // ponytail: a refunded lifetime ends now (the end date before it was not kept)
    const expiresAt =
      order.plan.days === -1 ? new Date() : new Date((license.expiresAt?.getTime() ?? Date.now()) - order.plan.days * DAY_MS);
    await tx.license.update({
      where: { userId: order.userId },
      data: { expiresAt, lifetime: order.plan.days === -1 ? false : license.lifetime, vip: otherPaid + usedCode > 0 },
    });
    await audit(adminId, "order.refunded", orderId, { userId: order.userId }, tx);
  });
}
