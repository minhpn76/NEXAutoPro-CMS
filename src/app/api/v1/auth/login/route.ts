import { z } from "zod";
import { accepted, body, route } from "@/lib/http";
import { emailField } from "@/lib/fields";
import { clientIp, deviceFrom } from "@/lib/auth/request";
import { rateLimit } from "@/lib/ratelimit";
import { login } from "@/lib/auth/accounts";

const schema = z.object({ email: emailField, password: z.string({ error: "wrong_credentials" }) });

export const POST = route(async (req) => {
  const { deviceId, locale } = deviceFrom(req);
  const { email, password } = await body(req, schema);
  rateLimit(`login:${clientIp(req)}:${email}`, 10, 60_000);
  const result = await login(email, password, deviceId, locale);
  if (result.needsOtp) return accepted({ status: "needs_otp" });
  const { needsOtp: _, ...auth } = result;
  return auth;
});
