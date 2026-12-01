import { afterEach, expect, test, vi } from "vitest";
import { call } from "./helpers";
import { POST as google } from "@/app/api/v1/auth/google/route";

afterEach(() => vi.unstubAllEnvs());

// The real verifier (no mock): without a Web client id there is nothing to check the token against
test("no Google client id configured", async () => {
  vi.stubEnv("GOOGLE_WEB_CLIENT_ID", "");
  const res = await call(google, { body: { idToken: "tok" } });
  expect(res.status).toBe(503);
  expect(res.json).toEqual({ error: "google_not_configured" });
});
