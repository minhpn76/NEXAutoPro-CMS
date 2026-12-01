import { z } from "zod";
import { prisma } from "../db";
import { CURRENCIES } from "../billing";
import { audit } from "../audit";

export const countrySchema = z.object({
  code: z.string().trim().regex(/^[A-Z]{2}$/, { error: "Mã nước: 2 chữ in hoa (ISO), ví dụ VN" }),
  name: z.string().trim().min(1, { error: "Cần tên nước" }),
  currency: z.enum(CURRENCIES),
  active: z.boolean(),
  isDefault: z.boolean(),
  sort: z.number().int(),
}).refine((c) => !c.isDefault || c.active, { error: "Nước mặc định phải đang bật" });

export type CountryInput = z.input<typeof countrySchema>;

/** Adds or updates a country; making it the default takes the flag from the others (there is always one). */
export async function saveCountry(adminId: string, input: CountryInput) {
  const c = countrySchema.parse(input);
  await prisma.$transaction(async (tx) => {
    if (c.isDefault) await tx.country.updateMany({ where: { isDefault: true, code: { not: c.code } }, data: { isDefault: false } });
    else if (await tx.country.count({ where: { isDefault: true, code: { not: c.code } } }) === 0) {
      throw new z.ZodError([{ code: "custom", path: ["isDefault"], message: "Cần một nước mặc định", input: c }]);
    }
    await tx.country.upsert({ where: { code: c.code }, update: c, create: c });
  });
  await audit(adminId, "country.save", c.code, c);
}

export const allCountries = () =>
  prisma.country.findMany({ include: { _count: { select: { prices: true } } }, orderBy: [{ sort: "asc" }, { code: "asc" }] });
