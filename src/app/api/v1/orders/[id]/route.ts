import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { ownOrder } from "@/lib/billing";

export const GET = route(async (req, { params }) => {
  const { user } = await requireUser(req);
  const order = await ownOrder(user.id, (await params).id);
  return { status: order.status.toLowerCase() };
});
