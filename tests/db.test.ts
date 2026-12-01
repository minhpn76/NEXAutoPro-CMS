import { expect, test } from "vitest";
import { prisma } from "@/lib/db";

test("seed puts the three plans in order, month at 59 000 VND", async () => {
  const plans = await prisma.plan.findMany({ orderBy: { sort: "asc" }, include: { prices: true } });
  expect(plans.map((p) => p.code)).toEqual(["month", "year", "lifetime"]);
  expect(plans[0].prices.find((p) => p.countryCode === "VN")?.amount).toBe(59000n);
});
