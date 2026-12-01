import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "../db";
import { ApiError } from "../http";
import { normalizeEmail } from "../fields";
import { verifyPassword } from "../auth/password";
import { rateLimit } from "../ratelimit";

export const ADMIN_COOKIE = "nex_admin";
const TTL_S = 12 * 3600;
const secret = () => new TextEncoder().encode(process.env.ADMIN_SESSION_SECRET);

/** Checks an admin's e-mail and password; returns the signed cookie value (12 h). */
export async function adminSignIn(rawEmail: string, password: string, ip: string) {
  const email = normalizeEmail(rawEmail);
  rateLimit(`admin:${ip}:${email}`, 10, 60_000);
  const user = await prisma.user.findFirst({ where: { email, role: "ADMIN", deletedAt: null, blockedAt: null } });
  if (!user?.passwordHash || !(await verifyPassword(user.passwordHash, password))) throw new ApiError("wrong_credentials");
  return new SignJWT({ role: "ADMIN" }).setProtectedHeader({ alg: "HS256" }).setSubject(user.id).setIssuedAt()
    .setExpirationTime(`${TTL_S}s`).sign(secret());
}

/** The admin a cookie belongs to, or null (bad signature, expired, no longer an admin). */
export async function verifyAdminCookie(value: string | undefined) {
  if (!value) return null;
  try {
    const { payload } = await jwtVerify(value, secret(), { algorithms: ["HS256"] });
    return prisma.user.findFirst({ where: { id: payload.sub, role: "ADMIN", deletedAt: null, blockedAt: null } });
  } catch {
    return null;
  }
}

/** For CMS pages and actions: the signed-in admin, else off to the sign-in page. */
export async function requireAdmin() {
  const admin = await verifyAdminCookie((await cookies()).get(ADMIN_COOKIE)?.value);
  if (!admin) redirect("/admin/login");
  return admin;
}

export const adminCookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/admin", maxAge: TTL_S };
