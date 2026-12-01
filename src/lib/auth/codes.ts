import { randomInt } from "node:crypto";

/** No 0/O/1/I: codes are read off a screen and typed by hand. */
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const randomCode = (length: number) =>
  Array.from({ length }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join("");

/** A user's own referral code: 7 characters, uniqueness is the database's job (retry on conflict). */
export const newReferralCode = () => randomCode(7);
