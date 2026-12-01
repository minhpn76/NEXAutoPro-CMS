import { z } from "zod";
import { body, route } from "@/lib/http";
import { rotateRefresh } from "@/lib/auth/tokens";
import { licenseBundle } from "@/lib/account-dto";

const schema = z.object({ refreshToken: z.string({ error: "signed_out" }) });

export const POST = route(async (req) => {
  const { refreshToken } = await body(req, schema);
  const { userId, deviceId, ...tokens } = await rotateRefresh(refreshToken);
  return { ...tokens, ...(await licenseBundle(userId, deviceId)) };
});
