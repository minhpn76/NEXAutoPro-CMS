import Link from "next/link";
import type { OrderStatus } from "@/generated/prisma/client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ActionButton } from "@/components/admin/action-button";
import { PageTitle } from "@/components/admin/page-title";
import { Pager } from "@/components/admin/pager";
import { listOrders } from "@/lib/admin/plans";
import { flag, ORDER_STATUS, planName } from "@/lib/admin/labels";
import { formatDate, formatMoney } from "@/lib/format";
import { cancelAction, markPaidAction, refundAction } from "./actions";

const STATUSES = Object.keys(ORDER_STATUS) as OrderStatus[];
const PAGE_SIZE = 25;

export default async function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  const sp = await searchParams;
  const status = STATUSES.find((s) => s === sp.status);
  const page = Math.max(1, Number(sp.page) || 1);
  const { rows, total } = await listOrders({ status, page, pageSize: PAGE_SIZE });
  return (
    <>
      <PageTitle title="Đơn hàng" description="Chưa có cổng thanh toán: đơn được ghi nhận khi bấm Đánh dấu đã thanh toán (hoặc nút thử trong app)." />
      <Card>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap gap-1">
            <Button nativeButton={false} size="sm" variant={!status ? "default" : "ghost"} render={<Link href="?" />}>Tất cả</Button>
            {STATUSES.map((s) => (
              <Button nativeButton={false} key={s} size="sm" variant={s === status ? "default" : "ghost"} render={<Link href={`?status=${s}`} />}>{ORDER_STATUS[s].label}</Button>
            ))}
          </div>
          <Table>
            <TableHeader>
              <TableRow><TableHead>Người dùng</TableHead><TableHead>Gói</TableHead><TableHead>Nước</TableHead><TableHead>Số tiền</TableHead><TableHead>Trạng thái</TableHead><TableHead>Tạo lúc</TableHead><TableHead>Thanh toán</TableHead><TableHead /></TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <TableRow><TableCell colSpan={8} className="text-muted-foreground">Không có đơn.</TableCell></TableRow>}
              {rows.map((o) => (
                <TableRow key={o.id}>
                  <TableCell><Link className="hover:underline" href={`/admin/users/${o.user.id}`}>{o.user.email}</Link></TableCell>
                  <TableCell>{planName(o.plan.name)}</TableCell>
                  <TableCell>{flag(o.country)}</TableCell>
                  <TableCell className="tabular-nums">{formatMoney(Number(o.amount), o.currency)}</TableCell>
                  <TableCell><Badge variant={ORDER_STATUS[o.status].variant}>{ORDER_STATUS[o.status].label}</Badge></TableCell>
                  <TableCell>{formatDate(o.createdAt)}</TableCell>
                  <TableCell>{formatDate(o.paidAt)}</TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-1">
                      {o.status === "PENDING" && <>
                        <ActionButton size="xs" variant="default" label="Đánh dấu đã thanh toán" action={markPaidAction.bind(null, o.id)}
                          confirm={`Cộng gói "${planName(o.plan.name)}" cho ${o.user.email}.`} />
                        <ActionButton size="xs" label="Hủy" action={cancelAction.bind(null, o.id)} confirm="Đơn sẽ không thanh toán được nữa." />
                      </>}
                      {o.status === "PAID" && (
                        <ActionButton size="xs" variant="destructive" label="Hoàn tiền" action={refundAction.bind(null, o.id)}
                          confirm="Trừ lại số ngày của gói. Ngày thưởng của người giới thiệu (nếu có) giữ nguyên." />
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Pager page={page} pageSize={PAGE_SIZE} total={total} params={{ status }} />
        </CardContent>
      </Card>
    </>
  );
}
