import { z } from "zod";

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const MIN_PASSWORD = 6;

export const normalizeEmail = (s: string) => s.trim().toLowerCase();

/** Field schemas whose messages are the API's error codes. */
export const emailField = z
  .string({ error: "email_invalid" })
  .transform(normalizeEmail)
  .pipe(z.string().regex(EMAIL, { error: "email_invalid" }));
export const passwordField = z.string({ error: "password_short" }).min(MIN_PASSWORD, { error: "password_short" });
export const otpField = z.string({ error: "otp_format" }).regex(/^\d{6}$/, { error: "otp_format" });
