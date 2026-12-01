import { noContent, route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { revokeDevice } from "@/lib/devices";

/** Signing out ends this device's sessions and frees its place (an account has 2). */
export const POST = route(async (req) => {
  const { user, deviceId } = await requireUser(req);
  await revokeDevice(user.id, deviceId);
  return noContent();
});
