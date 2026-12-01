import { z } from "zod";
import { body, route } from "@/lib/http";
import { requireUser } from "@/lib/auth/session";
import { redeemCode } from "@/lib/codes";
import { licenseBundle } from "@/lib/account-dto";

const schema = z.object({ code: z.string({ error: "code_invalid" }).min(1, { error: "code_invalid" }) });

export const POST = route(async (req) => {
  const { user, deviceId } = await requireUser(req);
  const { code } = await body(req, schema);
  await redeemCode(user.id, deviceId, code);
  return licenseBundle(user.id, deviceId);
});
