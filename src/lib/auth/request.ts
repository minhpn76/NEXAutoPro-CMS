import { ApiError } from "../http";

export const LOCALES = ["vi", "en", "th", "lo"] as const;

/** What the app says about itself on every call. `X-Device-Id` is already a hash made by the app. */
export function deviceFrom(req: Request) {
  const deviceId = req.headers.get("x-device-id")?.trim();
  if (!deviceId) throw new ApiError("device_missing");
  return { deviceId, appVersion: req.headers.get("x-app-version") ?? undefined, locale: localeOf(req) };
}

export function localeOf(req: Request): string {
  const lang = req.headers.get("accept-language")?.slice(0, 2).toLowerCase();
  return LOCALES.find((l) => l === lang) ?? "en";
}

export const clientIp = (req: Request) => req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";

export function bearer(req: Request): string {
  const auth = req.headers.get("authorization");
  if (!auth?.startsWith("Bearer ")) throw new ApiError("signed_out", 401);
  return auth.slice(7);
}
