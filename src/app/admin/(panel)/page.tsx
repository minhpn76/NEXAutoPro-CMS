import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DayChart } from "@/components/admin/day-chart";
import { PageTitle } from "@/components/admin/page-title";
import { StatCard } from "@/components/admin/stat-card";
import { overview } from "@/lib/stats";
import { formatMoney } from "@/lib/format";
import { flag } from "@/lib/admin/labels";

const num = (n: number) => n.toLocaleString("vi-VN");

export default async function OverviewPage() {
  const o = await overview();
  const total = o.byMethod.email + o.byMethod.google || 1;
  return (
    <>
      <PageTitle title="Tổng quan" description="Người dùng app, bản quyền và doanh thu. Ngày tính theo giờ UTC+7." />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Tổng người dùng" value={num(o.totalUsers)} />
        <StatCard label="Mới hôm nay" value={num(o.newToday)} hint={`7 ngày: ${num(o.new7d)} · 30 ngày: ${num(o.new30d)}`} />
        <StatCard label="Thiết bị hoạt động" value={num(o.activeDevices7d)} hint="Trong 7 ngày qua" />
        <StatCard label="Đơn đã thanh toán" value={num(o.paidOrders)} />
        <StatCard label="Đang dùng thử" value={num(o.trial)} />
        <StatCard label="VIP còn hạn" value={num(o.vipActive)} />
        <StatCard label="Vĩnh viễn" value={num(o.lifetime)} />
        <StatCard label="Đã hết hạn" value={num(o.expired)} />
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Đăng ký mới</CardTitle>
            <CardDescription>30 ngày qua</CardDescription>
          </CardHeader>
          <CardContent><DayChart data={o.signupsByDay} label="Đăng ký" /></CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Đơn đã thanh toán</CardTitle>
            <CardDescription>30 ngày qua</CardDescription>
          </CardHeader>
          <CardContent><DayChart data={o.paidByDay} label="Đơn" color="var(--chart-4)" /></CardContent>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader><CardTitle>Theo quốc gia</CardTitle><CardDescription>Người dùng theo nước của tài khoản, doanh thu theo nước lúc mua</CardDescription></CardHeader>
        <CardContent>
          <Table>
            <TableHeader><TableRow><TableHead>Nước</TableHead><TableHead className="text-right">Người dùng</TableHead><TableHead className="text-right">Doanh thu</TableHead></TableRow></TableHeader>
            <TableBody>
              {o.byCountry.map((c) => (
                <TableRow key={c.country}>
                  <TableCell>{flag(c.country)} {c.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{num(c.users)}</TableCell>
                  <TableCell className="text-right tabular-nums">{c.revenue.length ? c.revenue.map((r) => formatMoney(r.amount, r.currency)).join(" · ") : "—"}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Doanh thu</CardTitle><CardDescription>Tổng đã thu theo loại tiền · <Link className="underline" href="/admin/revenue">chi tiết</Link></CardDescription></CardHeader>
          <CardContent className="grid gap-2">
            {o.revenue.length === 0 && <p className="text-sm text-muted-foreground">Chưa có đơn nào.</p>}
            {o.revenue.map((r) => (
              <div key={r.currency} className="flex justify-between text-sm">
                <span className="text-muted-foreground">{r.currency}</span>
                <span className="font-medium tabular-nums">{formatMoney(r.amount, r.currency)}</span>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Cách đăng ký</CardTitle></CardHeader>
          <CardContent className="grid gap-3">
            {([["Email", o.byMethod.email], ["Google", o.byMethod.google]] as const).map(([label, n]) => (
              <div key={label} className="grid gap-1">
                <div className="flex justify-between text-sm"><span>{label}</span><span className="tabular-nums">{num(n)} · {Math.round((n / total) * 100)}%</span></div>
                <div className="h-2 rounded-full bg-muted"><div className="h-2 rounded-full bg-primary" style={{ width: `${(n / total) * 100}%` }} /></div>
              </div>
            ))}
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Giới thiệu nhiều nhất</CardTitle></CardHeader>
          <CardContent>
            <Table>
              <TableHeader><TableRow><TableHead>Email</TableHead><TableHead className="text-right">Người</TableHead></TableRow></TableHeader>
              <TableBody>
                {o.topReferrers.length === 0 && <TableRow><TableCell colSpan={2} className="text-muted-foreground">Chưa có.</TableCell></TableRow>}
                {o.topReferrers.map((r) => (
                  <TableRow key={r.email}><TableCell className="truncate">{r.email}</TableCell><TableCell className="text-right tabular-nums">{r.count}</TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
