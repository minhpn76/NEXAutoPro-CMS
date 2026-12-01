import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageTitle } from "@/components/admin/page-title";
import { PlanForm } from "@/components/admin/plan-form";
import { allPlans } from "@/lib/admin/plans";
import { allCountries } from "@/lib/admin/countries";
import { daysLabel, flag, planName } from "@/lib/admin/labels";
import { formatMoney } from "@/lib/format";

export default async function PlansPage() {
  const [plans, countryRows] = await Promise.all([allPlans(), allCountries()]);
  // Switched-off countries only while some plan still has a price there
  const countries = countryRows.filter((c) => c.active || c._count.prices > 0)
    .map((c) => ({ code: c.code, name: c.name, currency: c.currency, active: c.active }));
  return (
    <>
      <PageTitle title="Gói" description="Gói bán trong app. Mỗi nước một giá theo loại tiền của nước đó; nước không có giá thì không bán gói đó.">
        <PlanForm trigger="Thêm gói" countries={countries} />
      </PageTitle>
      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow><TableHead>Gói</TableHead><TableHead>Mã</TableHead><TableHead>Thời hạn</TableHead><TableHead>Giá theo nước</TableHead><TableHead>Đơn</TableHead><TableHead>Trạng thái</TableHead><TableHead /></TableRow>
            </TableHeader>
            <TableBody>
              {plans.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">{planName(p.name)}</TableCell>
                  <TableCell className="font-mono text-xs">{p.code}</TableCell>
                  <TableCell>{daysLabel(p.days)}</TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {p.prices.length === 0 && <span className="text-muted-foreground">Chưa có giá</span>}
                      {p.prices.map((x) => <Badge key={x.countryCode} variant="secondary">{flag(x.countryCode)} {formatMoney(Number(x.amount), x.country.currency)}</Badge>)}
                    </div>
                  </TableCell>
                  <TableCell className="tabular-nums">{p._count.orders}</TableCell>
                  <TableCell><Badge variant={p.active ? "default" : "outline"}>{p.active ? "Đang bán" : "Ẩn"}</Badge></TableCell>
                  <TableCell className="text-right">
                    <PlanForm trigger="Sửa" countries={countries} plan={{
                      id: p.id, code: p.code, name: p.name as Record<string, string>, days: p.days, active: p.active, sort: p.sort,
                      prices: p.prices.map((x) => ({ country: x.countryCode, amount: Number(x.amount) })),
                    }} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}
