import { route } from "@/lib/http";
import { listCountries } from "@/lib/countries";

export const GET = route(async () => Response.json(await listCountries()));
