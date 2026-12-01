"use server";

import { adminAction } from "@/lib/admin/action";
import { saveCountry, type CountryInput } from "@/lib/admin/countries";

export const saveCountryAction = async (input: CountryInput) =>
  adminAction("/admin/countries", "Đã lưu quốc gia", (admin) => saveCountry(admin, input));
