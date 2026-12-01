import { z } from "zod";
import { accepted, ApiError, body, route } from "@/lib/http";
import { emailField } from "@/lib/fields";
import { localeOf } from "@/lib/auth/request";
import { sendOtp } from "@/lib/auth/otp";
import { prisma } from "@/lib/db";

const schema = z.object({ email: emailField, purpose: z.enum(["register", "reset"]).default("register") });

export const POST = route(async (req) => {
  const { email, purpose } = await body(req, schema);
  const user = await prisma.user.findFirst({ where: { email, deletedAt: null } });
  // Nothing to verify: answer like a success so the call doesn't reveal accounts
  if (!user || (purpose === "register" && user.emailVerifiedAt)) return accepted();
  if (purpose === "register" && !user.passwordHash) throw new ApiError("no_account");
  await sendOtp(email, purpose === "register" ? "REGISTER" : "RESET", localeOf(req));
  return accepted();
});
