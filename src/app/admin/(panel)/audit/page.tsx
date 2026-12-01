import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageTitle } from "@/components/admin/page-title";
import { Pager } from "@/components/admin/pager";
import { listAudit } from "@/lib/admin/users";
import { formatDate } from "@/lib/format";

const PAGE_SIZE = 50;

export default async function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const { rows, total } = await listAudit(page, PAGE_SIZE);
  return (
    <>
      <PageTitle title="Nhật ký" description="Mọi thao tác của quản trị viên và các sự kiện thanh toán, mới nhất trước." />
      <Card>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Lúc</TableHead><TableHead>Ai</TableHead><TableHead>Thao tác</TableHead><TableHead>Đối tượng</TableHead><TableHead>Chi tiết</TableHead></TableRow></TableHeader>
            <TableBody>
              {rows.length === 0 && <TableRow><TableCell colSpan={5} className="text-muted-foreground">Chưa có gì.</TableCell></TableRow>}
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="whitespace-nowrap">{formatDate(r.createdAt)}</TableCell>
                  <TableCell>{r.actor}</TableCell>
                  <TableCell className="font-mono text-xs">{r.action}</TableCell>
                  <TableCell className="max-w-48 truncate font-mono text-xs">{r.target}</TableCell>
                  <TableCell className="max-w-72 truncate font-mono text-xs">{JSON.stringify(r.data)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pager page={page} pageSize={PAGE_SIZE} total={total} params={{}} />
        </CardContent>
      </Card>
    </>
  );
}
