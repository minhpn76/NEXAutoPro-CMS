import { z } from "zod";
import { body, route } from "@/lib/http";
import { emailField } from "@/lib/fields";
import { deviceFrom } from "@/lib/auth/request";
import { verifyRegistration } from "@/lib/auth/accounts";

const schema = z.object({ email: emailField, code: z.string({ error: "otp_format" }) });

export const POST = route(async (req) => {
  const { deviceId } = deviceFrom(req);
  const { email, code } = await body(req, schema);
  return verifyRegistration(email, code, deviceId);
});
