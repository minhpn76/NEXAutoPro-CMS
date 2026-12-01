import { requireAdmin } from "@/lib/admin/session";
import { codesCsv } from "@/lib/admin/plans";

export async function GET() {
  await requireAdmin();
  return new Response(await codesCsv(), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="nexauto-codes.csv"` },
  });
}
