import { noContent, route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { deleteAccount } from "@/lib/auth/accounts";

export const DELETE = route(async (req) => {
  const { user } = await requireUser(req);
  await deleteAccount(user.id);
  return noContent();
});
