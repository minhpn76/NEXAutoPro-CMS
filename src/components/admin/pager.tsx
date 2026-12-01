import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Previous / next links keeping the other query parameters. */
export function Pager({ page, pageSize, total, params }: { page: number; pageSize: number; total: number; params: Record<string, string | undefined> }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => "?" + new URLSearchParams({ ...Object.fromEntries(Object.entries(params).filter(([, v]) => v)), page: String(p) } as Record<string, string>);
  return (
    <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
      <span>{total.toLocaleString("vi-VN")} mục · trang {page}/{pages}</span>
      <div className="flex gap-2">
        {page > 1 ? <Button nativeButton={false} variant="outline" size="sm" render={<Link href={href(page - 1)} />}>Trước</Button> : <Button variant="outline" size="sm" disabled>Trước</Button>}
        {page < pages ? <Button nativeButton={false} variant="outline" size="sm" render={<Link href={href(page + 1)} />}>Sau</Button> : <Button variant="outline" size="sm" disabled>Sau</Button>}
      </div>
    </div>
  );
}
