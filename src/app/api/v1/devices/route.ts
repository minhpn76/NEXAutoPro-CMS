import { route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { listDevices } from "@/lib/devices";

export const GET = route(async (req) => {
  const { user, deviceId } = await requireUser(req);
  return Response.json(await listDevices(user.id, deviceId));
});
