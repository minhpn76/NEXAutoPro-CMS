import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { CountryForm } from "@/components/admin/country-form";
import { PageTitle } from "@/components/admin/page-title";
import { allCountries } from "@/lib/admin/countries";
import { flag } from "@/lib/admin/labels";

export default async function CountriesPage() {
  const countries = await allCountries();
  return (
    <>
      <PageTitle title="Quốc gia" description="Mỗi nước có bộ gói, giá và loại tiền riêng. App đoán nước theo SIM lúc đăng ký; khi mua gói người dùng chọn lại được.">
        <CountryForm trigger="Thêm quốc gia" />
      </PageTitle>
      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow><TableHead>Nước</TableHead><TableHead>Mã</TableHead><TableHead>Loại tiền</TableHead><TableHead>Gói có giá</TableHead><TableHead>Trạng thái</TableHead><TableHead /></TableRow>
            </TableHeader>
            <TableBody>
              {countries.map((c) => (
                <TableRow key={c.code}>
                  <TableCell className="font-medium">{flag(c.code)} {c.name}</TableCell>
                  <TableCell className="font-mono text-xs">{c.code}</TableCell>
                  <TableCell>{c.currency}</TableCell>
                  <TableCell className="tabular-nums">{c._count.prices}</TableCell>
                  <TableCell className="flex gap-1">
                    <Badge variant={c.active ? "default" : "outline"}>{c.active ? "Đang bán" : "Tắt"}</Badge>
                    {c.isDefault && <Badge variant="secondary">Mặc định</Badge>}
                  </TableCell>
                  <TableCell className="text-right">
                    <CountryForm trigger="Sửa" country={{ code: c.code, name: c.name, currency: c.currency, active: c.active, isDefault: c.isDefault, sort: c.sort }} />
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
