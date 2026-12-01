import { noContent, route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { revokeDevice } from "@/lib/devices";

export const DELETE = route(async (req, { params }) => {
  const { user } = await requireUser(req);
  await revokeDevice(user.id, (await params).id);
  return noContent();
});
