import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { referralStats } from "@/lib/referral";

export const GET = route(async (req) => {
  const { user } = await requireUser(req);
  return referralStats(user.id);
});
