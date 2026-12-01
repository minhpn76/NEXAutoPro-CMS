"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { ADMIN_COOKIE, adminCookieOptions, adminSignIn } from "@/lib/admin/session";
import { ApiError } from "@/lib/http";

export async function signIn(_: { error?: string }, form: FormData): Promise<{ error?: string }> {
  try {
    const ip = (await headers()).get("x-forwarded-for")?.split(",")[0] ?? "local";
    const value = await adminSignIn(String(form.get("email") ?? ""), String(form.get("password") ?? ""), ip);
    (await cookies()).set(ADMIN_COOKIE, value, adminCookieOptions);
  } catch (e) {
    if (e instanceof ApiError) return { error: e.code === "rate_limited" ? "Thử lại sau một phút." : "Sai email hoặc mật khẩu." };
    throw e;
  }
  redirect("/admin");
}

export async function signOut() {
  (await cookies()).delete({ name: ADMIN_COOKIE, path: "/admin" });
  redirect("/admin/login");
}
