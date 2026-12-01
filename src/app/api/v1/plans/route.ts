import { z } from "zod";
import { route } from "@/lib/http";
import { CURRENCIES, listPlans } from "@/lib/billing";
import { localeOf } from "@/lib/auth/request";

const currency = z.enum(CURRENCIES, { error: "currency_invalid" });

export const GET = route(async (req) => {
  const c = currency.parse(new URL(req.url).searchParams.get("currency") ?? "USD");
  return Response.json(await listPlans(c, localeOf(req)));
});
