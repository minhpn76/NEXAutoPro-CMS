import { z } from "zod";
import { accepted, body, route } from "@/lib/http";
import { emailField } from "@/lib/fields";
import { clientIp, localeOf } from "@/lib/auth/request";
import { rateLimit } from "@/lib/ratelimit";
import { forgotPassword } from "@/lib/auth/accounts";

const schema = z.object({ email: emailField });

export const POST = route(async (req) => {
  const { email } = await body(req, schema);
  rateLimit(`forgot:${clientIp(req)}:${email}`, 10, 60_000);
  await forgotPassword(email, localeOf(req));
  return accepted();
});
