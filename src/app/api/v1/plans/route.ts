import { route } from "@/lib/http";
import { listPlans } from "@/lib/billing";
import { localeOf } from "@/lib/auth/request";

/** Plans of `?country=` (an unknown or switched-off country gets the default country's plans). */
export const GET = route(async (req) => Response.json(await listPlans(new URL(req.url).searchParams.get("country"), localeOf(req))));
