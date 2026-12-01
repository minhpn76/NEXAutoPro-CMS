import { z } from "zod";
import { accepted, body, route } from "@/lib/http";
import { emailField, passwordField } from "@/lib/fields";
import { clientIp, localeOf } from "@/lib/auth/request";
import { rateLimit } from "@/lib/ratelimit";
import { register } from "@/lib/auth/accounts";

const schema = z.object({ email: emailField, password: passwordField, acceptedTerms: z.boolean().optional() });

export const POST = route(async (req) => {
  // Each call mails someone: cap it per network address, not only per e-mail
  rateLimit(`register:${clientIp(req)}`, 10, 60_000);
  const { email, password, acceptedTerms } = await body(req, schema);
  const country = req.headers.get("x-country") ?? undefined;
  await register(email, password, acceptedTerms === true, localeOf(req), country);
  return accepted({ status: "needs_otp" });
});
