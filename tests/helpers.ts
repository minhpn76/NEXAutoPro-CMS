import { mailer } from "@/lib/mail";

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Promise<Response>;

export interface CallOptions {
  method?: string;
  body?: unknown;
  token?: string;
  deviceId?: string | null;
  locale?: string;
  params?: Record<string, string>;
  ip?: string;
  query?: string;
  /** X-Country, the app's SIM guess */
  country?: string;
}

/** Calls a route handler the way the app would: JSON body, device headers, Bearer token. */
export async function call(handler: Handler, o: CallOptions = {}) {
  const headers: Record<string, string> = { "content-type": "application/json", "x-forwarded-for": o.ip ?? "1.2.3.4" };
  if (o.deviceId !== null) headers["x-device-id"] = o.deviceId ?? "dev-1";
  headers["x-app-version"] = "0.1.0";
  if (o.country) headers["x-country"] = o.country;
  headers["accept-language"] = o.locale ?? "en";
  if (o.token) headers.authorization = `Bearer ${o.token}`;
  const req = new Request(`http://test/api${o.query ?? ""}`, {
    method: o.method ?? "POST",
    headers,
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  });
  const res = await handler(req, { params: Promise.resolve(o.params ?? {}) });
  const text = await res.text();
  return { status: res.status, json: text ? JSON.parse(text) : null };
}

/** The 6-digit code in the last mail sent to [email]. */
export function lastCode(email: string): string {
  const mail = [...mailer.outbox].reverse().find((m) => m.to === email);
  const code = mail?.text.match(/\b\d{6}\b/)?.[0];
  if (!code) throw new Error(`no code mailed to ${email}`);
  return code;
}

/** Registers and verifies an account; returns the auth response (tokens + account). */
export async function registerVerified(email: string, password = "secret1", deviceId = "dev-1") {
  const register = (await import("@/app/api/v1/auth/register/route")).POST;
  const verify = (await import("@/app/api/v1/auth/verify-otp/route")).POST;
  await call(register, { body: { email, password, acceptedTerms: true }, deviceId });
  const res = await call(verify, { body: { email, code: lastCode(email.trim().toLowerCase()), purpose: "register" }, deviceId });
  if (res.status !== 200) throw new Error(`verify failed: ${JSON.stringify(res.json)}`);
  return res.json as { accessToken: string; refreshToken: string; account: Record<string, unknown>; licenseToken?: string };
}
