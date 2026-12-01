import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageTitle } from "@/components/admin/page-title";
import { revenueSummary } from "@/lib/revenue";
import { flag } from "@/lib/admin/labels";
import { formatMoney } from "@/lib/format";

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between border-b py-1.5 text-sm last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums">{children}</span>
    </div>
  );
}

export default async function RevenuePage() {
  const r = await revenueSummary();
  const currencies = r.byCurrency.map((c) => c.currency);
  return (
    <>
      <PageTitle title="Doanh thu" description="Tiền đã thu từ các đơn đã thanh toán (đơn hoàn tiền tính riêng). Mỗi loại tiền một tổng; ngày theo giờ UTC+7." />
      {r.byCurrency.length === 0 && <p className="text-sm text-muted-foreground">Chưa thu được đơn nào.</p>}
      <div className="grid gap-4 md:grid-cols-2">
        {r.byCurrency.map((c) => (
          <Card key={c.currency}>
            <CardHeader>
              <CardDescription>Tổng đã thu · {c.currency}</CardDescription>
              <CardTitle className="text-3xl tabular-nums">{formatMoney(c.total, c.currency)}</CardTitle>
              <p className="text-xs text-muted-foreground">{c.orders.toLocaleString("vi-VN")} đơn đã thanh toán</p>
            </CardHeader>
            <CardContent>
              <Line label="Hôm nay">{formatMoney(c.today, c.currency)}</Line>
              <Line label="7 ngày qua">{formatMoney(c.last7d, c.currency)}</Line>
              <Line label="Tháng này">{formatMoney(c.thisMonth, c.currency)}</Line>
              <Line label={`Đã hoàn tiền (${c.refundedOrders} đơn)`}>{formatMoney(c.refunded, c.currency)}</Line>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Theo quốc gia và gói</CardTitle><CardDescription>Từ trước tới nay</CardDescription></CardHeader>
          <CardContent>
            <Table>
              <TableHeader><TableRow><TableHead>Nước</TableHead><TableHead>Gói</TableHead><TableHead className="text-right">Đơn</TableHead><TableHead className="text-right">Đã thu</TableHead></TableRow></TableHeader>
              <TableBody>
                {r.byPlan.length === 0 && <TableRow><TableCell colSpan={4} className="text-muted-foreground">Chưa có.</TableCell></TableRow>}
                {r.byPlan.map((p) => (
                  <TableRow key={p.country + p.plan}>
                    <TableCell>{flag(p.country)} {p.countryName}</TableCell>
                    <TableCell>{p.plan}</TableCell>
                    <TableCell className="text-right tabular-nums">{p.orders}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatMoney(p.amount, p.currency)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>12 tháng gần nhất</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow><TableHead>Tháng</TableHead>{currencies.map((c) => <TableHead key={c} className="text-right">{c}</TableHead>)}</TableRow>
              </TableHeader>
              <TableBody>
                {[...r.byMonth].reverse().map((m) => (
                  <TableRow key={m.month}>
                    <TableCell>{m.month.slice(5)}/{m.month.slice(0, 4)}</TableCell>
                    {currencies.map((c) => (
                      <TableCell key={c} className="text-right tabular-nums">{m.amounts[c] ? formatMoney(m.amounts[c], c) : "—"}</TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
