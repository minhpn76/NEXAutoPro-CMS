import { z } from "zod";
import { accepted, body, route } from "@/lib/http";
import { emailField, passwordField } from "@/lib/fields";
import { localeOf } from "@/lib/auth/request";
import { register } from "@/lib/auth/accounts";

const schema = z.object({ email: emailField, password: passwordField, acceptedTerms: z.boolean().optional() });

export const POST = route(async (req) => {
  const { email, password, acceptedTerms } = await body(req, schema);
  await register(email, password, acceptedTerms === true, localeOf(req));
  return accepted({ status: "needs_otp" });
});
