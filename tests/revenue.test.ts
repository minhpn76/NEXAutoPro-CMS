import { expect, test } from "vitest";
import { prisma } from "@/lib/db";
import { revenueSummary } from "@/lib/revenue";

const NOW = new Date("2026-12-15T05:00:00Z"); // noon in Bangkok
const DAY = 86_400_000;

test("money collected per currency: all time, today, 7 days, this month; refunds apart; pending ignored", async () => {
  const user = await prisma.user.create({ data: { email: "a@b.co", displayName: "a", referralCode: "R1", country: "TH" } });
  const plan = async (code: string) => (await prisma.plan.findUniqueOrThrow({ where: { code } })).id;
  const order = async (code: string, country: string, currency: "THB" | "LAK", amount: bigint, status: "PAID" | "REFUNDED" | "PENDING", ago: number) =>
    prisma.order.create({
      data: { userId: user.id, planId: await plan(code), country, currency, amount, status, paidAt: status === "PENDING" ? null : new Date(NOW.getTime() - ago * DAY), expiresAt: NOW },
    });
  await order("month", "TH", "THB", 99n, "PAID", 0);
  await order("year", "TH", "THB", 690n, "PAID", 3);
  await order("lifetime", "TH", "THB", 1390n, "PAID", 20);
  await order("month", "LA", "LAK", 39000n, "PAID", 0);
  await order("month", "TH", "THB", 99n, "REFUNDED", 1);
  await order("year", "TH", "THB", 690n, "PENDING", 0);

  const r = await revenueSummary(NOW);
  expect(r.byCurrency).toEqual([
    { currency: "LAK", total: 39000, today: 39000, last7d: 39000, thisMonth: 39000, orders: 1, refunded: 0, refundedOrders: 0 },
    { currency: "THB", total: 2179, today: 99, last7d: 789, thisMonth: 789, orders: 3, refunded: 99, refundedOrders: 1 },
  ]);
  expect(r.byMonth).toHaveLength(12);
  expect(r.byMonth.at(-1)).toEqual({ month: "2026-12", amounts: { THB: 789, LAK: 39000 } });
  expect(r.byMonth.at(-2)).toEqual({ month: "2026-11", amounts: { THB: 1390 } });
  expect(r.byPlan).toEqual([
    { country: "TH", countryName: "ประเทศไทย", plan: "Vĩnh viễn", currency: "THB", orders: 1, amount: 1390 },
    { country: "TH", countryName: "ประเทศไทย", plan: "1 năm", currency: "THB", orders: 1, amount: 690 },
    { country: "TH", countryName: "ประเทศไทย", plan: "1 tháng", currency: "THB", orders: 1, amount: 99 },
    { country: "LA", countryName: "ລາວ", plan: "1 tháng", currency: "LAK", orders: 1, amount: 39000 },
  ]);
});

test("no orders: empty summary, twelve empty months", async () => {
  const r = await revenueSummary(NOW);
  expect(r.byCurrency).toEqual([]);
  expect(r.byPlan).toEqual([]);
  expect(r.byMonth.every((m) => Object.keys(m.amounts).length === 0)).toBe(true);
});
