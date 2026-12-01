import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ActionButton } from "@/components/admin/action-button";
import { CodesForm } from "@/components/admin/codes-form";
import { PageTitle } from "@/components/admin/page-title";
import { Pager } from "@/components/admin/pager";
import { listCodes } from "@/lib/admin/plans";
import { daysLabel } from "@/lib/admin/labels";
import { formatDate } from "@/lib/format";
import { revokeCodeAction } from "./actions";

const PAGE_SIZE = 50;

export default async function CodesPage({ searchParams }: PageProps<"/admin/codes">) {
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const { rows, total } = await listCodes({ page, pageSize: PAGE_SIZE });
  return (
    <>
      <PageTitle title="Mã kích hoạt">
        <Button nativeButton={false} variant="outline" size="sm" render={<a href="/admin/codes/export" />}>Xuất CSV</Button>
      </PageTitle>
      <div className="grid gap-4">
        <CodesForm />
        <Card>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow><TableHead>Mã</TableHead><TableHead>Giá trị</TableHead><TableHead>Trạng thái</TableHead><TableHead>Người dùng</TableHead><TableHead>Tạo lúc</TableHead><TableHead /></TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 && <TableRow><TableCell colSpan={6} className="text-muted-foreground">Chưa có mã.</TableCell></TableRow>}
                {rows.map((c) => (
                  <TableRow key={c.code}>
                    <TableCell className="font-mono">{c.code}</TableCell>
                    <TableCell>{daysLabel(c.days)}</TableCell>
                    <TableCell>
                      {c.revokedAt ? <Badge variant="destructive">Đã thu hồi</Badge> : c.usedAt ? <Badge>Đã dùng</Badge> : <Badge variant="secondary">Chưa dùng</Badge>}
                    </TableCell>
                    <TableCell>{c.usedBy ?? "—"}</TableCell>
                    <TableCell>{formatDate(c.createdAt)}</TableCell>
                    <TableCell className="text-right">
                      {!c.usedAt && !c.revokedAt && (
                        <ActionButton size="xs" variant="destructive" label="Thu hồi" action={revokeCodeAction.bind(null, c.code)} confirm="Mã này sẽ không dùng được nữa." />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <Pager page={page} pageSize={PAGE_SIZE} total={total} params={{}} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
