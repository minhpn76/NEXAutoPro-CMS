import { z } from "zod";
import { body, noContent, route } from "@/lib/http";
import { passwordField } from "@/lib/fields";
import { requireUser } from "@/lib/auth/session";
import { changePassword } from "@/lib/auth/accounts";

const schema = z.object({ current: z.string({ error: "wrong_password" }), new: passwordField });

export const POST = route(async (req) => {
  const { user } = await requireUser(req);
  const { current, new: next } = await body(req, schema);
  await changePassword(user, current, next);
  return noContent();
});
