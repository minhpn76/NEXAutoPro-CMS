import { unstable_rethrow } from "next/navigation";
import { ZodError, type z } from "zod";

/** An error the app understands: `{"error": code}` with an HTTP status. Codes map to the app's `err_*` strings. */
export class ApiError extends Error {
  constructor(public code: string, public status = 400) {
    super(code);
  }
}

type Ctx = { params: Promise<Record<string, string>> };

/** Wraps a route handler: objects become JSON, ApiError/zod errors become `{error}`, anything else a 500. */
export function route(handler: (req: Request, ctx: Ctx) => Promise<Response | object>) {
  return async (req: Request, ctx: Ctx): Promise<Response> => {
    try {
      const result = await handler(req, ctx);
      return result instanceof Response ? result : Response.json(result);
    } catch (e) {
      // Next's own signals (prerender bail-out, redirects) must pass through
      unstable_rethrow(e);
      if (e instanceof ApiError) return Response.json({ error: e.code }, { status: e.status });
      if (e instanceof ZodError) return Response.json({ error: e.issues[0]?.message ?? "invalid" }, { status: 400 });
      console.error(e);
      return Response.json({ error: "server_error" }, { status: 500 });
    }
  };
}

export const noContent = () => new Response(null, { status: 204 });
export const accepted = (data: object = {}) => Response.json(data, { status: 202 });

/** The JSON body checked against [schema]; zod messages are the error codes. */
export async function body<T extends z.ZodType>(req: Request, schema: T): Promise<z.infer<T>> {
  const raw = await req.json().catch(() => ({}));
  return schema.parse(raw);
}
