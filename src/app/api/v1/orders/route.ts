import { z } from "zod";
import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { createOrder, CURRENCIES, orderDto } from "@/lib/billing";

const schema = z.object({ planId: z.string({ error: "plan_unavailable" }), currency: z.enum(CURRENCIES, { error: "plan_unavailable" }) });

export const POST = route(async (req) => {
  const { user } = await requireUser(req);
  const { planId, currency } = await body(req, schema);
  return orderDto(await createOrder(user.id, planId, currency));
});
