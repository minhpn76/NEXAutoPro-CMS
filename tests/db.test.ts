import { expect, test } from "vitest";
import { prisma } from "@/lib/db";

test("seed: Thailand (default) and Laos, three plans priced in both", async () => {
  const countries = await prisma.country.findMany({ orderBy: { sort: "asc" } });
  expect(countries.map((c) => [c.code, c.currency, c.isDefault])).toEqual([["TH", "THB", true], ["LA", "LAK", false]]);
  const plans = await prisma.plan.findMany({ orderBy: { sort: "asc" }, include: { prices: true } });
  expect(plans.map((p) => p.code)).toEqual(["month", "year", "lifetime"]);
  const price = (code: string) => plans[0].prices.find((p) => p.countryCode === code)?.amount;
  expect([price("TH"), price("LA"), price("VN")]).toEqual([99n, 39000n, undefined]);
});
