import { jwtVerify } from "jose";
import { NextResponse, type NextRequest } from "next/server";

/** CMS pages need an admin cookie; the signature is checked here, the admin row by each page (requireAdmin). */
export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === "/admin/login") return NextResponse.next();
  const cookie = request.cookies.get("nex_admin")?.value;
  try {
    if (!cookie) throw new Error("no cookie");
    await jwtVerify(cookie, new TextEncoder().encode(process.env.ADMIN_SESSION_SECRET), { algorithms: ["HS256"] });
    return NextResponse.next();
  } catch {
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }
}

export const config = { matcher: "/admin/:path*" };
