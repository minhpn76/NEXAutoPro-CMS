import type { Country } from "@/generated/prisma/client";
import { prisma } from "./db";

/** The active countries, as the app lists them on the Renew screen. */
export async function listCountries() {
  const rows = await prisma.country.findMany({ where: { active: true }, orderBy: [{ sort: "asc" }, { code: "asc" }] });
  return rows.map((c) => ({ code: c.code, name: c.name, currency: c.currency, isDefault: c.isDefault }));
}

/** [code] if it is an active country, else the default country (unknown, switched off or missing). */
export async function resolveCountry(code?: string | null): Promise<Country> {
  const wanted = code?.trim().toUpperCase();
  const found = wanted ? await prisma.country.findFirst({ where: { code: wanted, active: true } }) : null;
  return found ?? (await prisma.country.findFirst({ where: { isDefault: true } })) ?? prisma.country.findFirstOrThrow({ orderBy: { sort: "asc" } });
}
