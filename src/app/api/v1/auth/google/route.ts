import { z } from "zod";
import { body, route } from "@/lib/http";
import { deviceFrom } from "@/lib/auth/request";
import { signInWithGoogle } from "@/lib/auth/accounts";

const schema = z.object({ idToken: z.string({ error: "google_rejected" }).min(1, { error: "google_rejected" }) });

export const POST = route(async (req) => {
  const { deviceId, locale } = deviceFrom(req);
  const { idToken } = await body(req, schema);
  return signInWithGoogle(idToken, deviceId, locale);
});
