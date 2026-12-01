import { z } from "zod";
import { body, noContent, route } from "@/lib/http";
import { emailField, passwordField } from "@/lib/fields";
import { resetPassword } from "@/lib/auth/accounts";

const schema = z.object({ email: emailField, code: z.string({ error: "otp_format" }), newPassword: passwordField });

export const POST = route(async (req) => {
  const { email, code, newPassword } = await body(req, schema);
  await resetPassword(email, code, newPassword);
  return noContent();
});
