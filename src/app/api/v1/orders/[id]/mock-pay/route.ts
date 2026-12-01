import { ApiError, route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { markPaid, orderDto, ownOrder } from "@/lib/billing";

/** Stands in for a payment provider until one exists: only when PAYMENTS_MOCK=true. */
export const POST = route(async (req, { params }) => {
  if (process.env.PAYMENTS_MOCK !== "true") throw new ApiError("not_found", 404);
  const { user } = await requireUser(req);
  const order = await ownOrder(user.id, (await params).id);
  return orderDto(await markPaid(order.id));
});
