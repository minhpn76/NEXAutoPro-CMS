import { createHmac, randomInt } from "node:crypto";
import type { OtpPurpose } from "@/generated/prisma/client";
import { prisma } from "../db";
import { ApiError } from "../http";
import { mailer, otpMail } from "../mail";

const LIFE_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;
const RESEND_GAP_MS = 60_000;
const PER_HOUR = 5;

const hashCode = (email: string, code: string) =>
  createHmac("sha256", process.env.JWT_SECRET ?? "").update(`${email}:${code}`).digest("hex");

/** Mails a fresh 6-digit code: at least 60 s after the last one, at most 5 an hour. */
export async function sendOtp(email: string, purpose: OtpPurpose, locale: string) {
  const now = Date.now();
  const recent = await prisma.emailOtp.findMany({
    where: { email, purpose, createdAt: { gt: new Date(now - 3_600_000) } },
    orderBy: { createdAt: "desc" },
  });
  if (recent.length >= PER_HOUR || (recent[0] && now - recent[0].createdAt.getTime() < RESEND_GAP_MS)) {
    throw new ApiError("rate_limited", 429);
  }
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  await prisma.emailOtp.create({ data: { email, purpose, codeHash: hashCode(email, code), expiresAt: new Date(now + LIFE_MS) } });
  await mailer.send(otpMail(email, code, purpose === "REGISTER" ? "register" : "reset", locale));
}

/** Checks [code] against the latest unused code; consumes it when right. */
export async function checkOtp(email: string, purpose: OtpPurpose, code: string) {
  if (!/^\d{6}$/.test(code)) throw new ApiError("otp_format");
  const otp = await prisma.emailOtp.findFirst({ where: { email, purpose, consumedAt: null }, orderBy: { createdAt: "desc" } });
  if (!otp) throw new ApiError("otp_wrong");
  if (otp.attempts >= MAX_ATTEMPTS) throw new ApiError("too_many_attempts", 429);
  if (otp.expiresAt.getTime() < Date.now()) throw new ApiError("otp_expired");
  if (otp.codeHash !== hashCode(email, code)) {
    await prisma.emailOtp.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
    throw new ApiError("otp_wrong");
  }
  await prisma.emailOtp.update({ where: { id: otp.id }, data: { consumedAt: new Date() } });
}
