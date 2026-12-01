import { z } from "zod";
import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { createOrder, orderDto } from "@/lib/billing";

const schema = z.object({ planId: z.string({ error: "plan_unavailable" }), country: z.string({ error: "plan_unavailable" }) });

export const POST = route(async (req) => {
  const { user } = await requireUser(req);
  const { planId, country } = await body(req, schema);
  return orderDto(await createOrder(user.id, planId, country));
});
