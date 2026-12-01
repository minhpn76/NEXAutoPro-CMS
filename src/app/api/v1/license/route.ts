import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { licenseBundle } from "@/lib/account-dto";

export const GET = route(async (req) => {
  const { user, deviceId } = await requireUser(req);
  return licenseBundle(user.id, deviceId);
});
