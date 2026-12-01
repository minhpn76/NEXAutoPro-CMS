import { z } from "zod";
import { body, route } from "@/lib/http";
import { rotateRefresh } from "@/lib/auth/tokens";
import { accountOf } from "@/lib/account-dto";

const schema = z.object({ refreshToken: z.string({ error: "signed_out" }) });

export const POST = route(async (req) => {
  const { refreshToken } = await body(req, schema);
  const { userId, deviceId: _, ...tokens } = await rotateRefresh(refreshToken);
  return { ...tokens, account: await accountOf(userId) };
});
