import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ActionButton } from "@/components/admin/action-button";
import { NumberDialog } from "@/components/admin/number-dialog";
import { PageTitle } from "@/components/admin/page-title";
import { prisma } from "@/lib/db";
import { userDetail } from "@/lib/admin/users";
import { flag, ORDER_STATUS, planName, userBadge } from "@/lib/admin/labels";
import { formatDate, formatMoney } from "@/lib/format";
import { addDaysAction, blockAction, countryAction, lifetimeAction, revokeDeviceAction } from "../actions";
import { CountrySelect } from "@/components/admin/country-select";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b py-2 text-sm last:border-0">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{children}</span>
    </div>
  );
}

export default async function UserPage({ params }: PageProps<"/admin/users/[id]">) {
  const { id } = await params;
  if (!(await prisma.user.findUnique({ where: { id }, select: { id: true } }))) notFound();
  const [u, countries] = await Promise.all([userDetail(id), prisma.country.findMany({ orderBy: [{ sort: "asc" }, { code: "asc" }] })]);
  const badge = userBadge(u.license, u.blockedAt);
  const devices = u.devices.filter((d) => !d.revokedAt);
  return (
    <>
      <PageTitle title={u.email} description={`${u.displayName} · ${u.googleSub ? "Google" : "Email"} · đăng ký ${formatDate(u.createdAt)}`}>
        <div className="flex flex-wrap gap-2">
          <NumberDialog label="Cộng ngày" field="Số ngày" initial={30} action={addDaysAction.bind(null, u.id)}
            description="Cộng vào hạn còn lại (hoặc tính từ hôm nay nếu đã hết hạn). Tài khoản thành VIP." />
          {!u.license?.lifetime && (
            <ActionButton label="Cấp vĩnh viễn" action={lifetimeAction.bind(null, u.id)} confirm="Tài khoản sẽ dùng vĩnh viễn, không còn hạn." />
          )}
          {u.blockedAt
            ? <ActionButton label="Mở khóa" action={blockAction.bind(null, u.id, false)} />
            : <ActionButton label="Khóa tài khoản" variant="destructive" action={blockAction.bind(null, u.id, true)}
                confirm="Người dùng bị đăng xuất khỏi mọi máy và không đăng nhập lại được cho tới khi mở khóa." />}
        </div>
      </PageTitle>

      <Tabs defaultValue="license">
        <TabsList>
          <TabsTrigger value="license">Bản quyền</TabsTrigger>
          <TabsTrigger value="devices">Thiết bị ({devices.length})</TabsTrigger>
          <TabsTrigger value="orders">Đơn hàng ({u.orders.length})</TabsTrigger>
          <TabsTrigger value="referrals">Giới thiệu ({u.referrals.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="license">
          <Card className="max-w-xl">
            <CardContent>
              <Row label="Trạng thái"><Badge variant={badge.variant}>{badge.label}</Badge></Row>
              <Row label="Hết hạn">{u.license?.lifetime ? "Không bao giờ" : formatDate(u.license?.expiresAt)}</Row>
              <Row label="Bắt đầu dùng thử">{formatDate(u.license?.trialStartedAt)}</Row>
              <Row label="Mã giới thiệu">{u.referralCode}</Row>
              <Row label="Được giới thiệu bởi">{u.referredBy?.email ?? "—"}</Row>
              <Row label="Quốc gia">
                <CountrySelect value={u.country ?? ""} countries={countries.map((c) => ({ code: c.code, label: `${flag(c.code)} ${c.name}` }))}
                  action={countryAction.bind(null, u.id)} />
              </Row>
              <Row label="Ngôn ngữ">{u.locale}</Row>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="devices">
          <Card>
            <CardContent>
              <Table>
                <TableHeader><TableRow><TableHead>Mã máy</TableHead><TableHead>Phiên bản app</TableHead><TableHead>Lần đầu</TableHead><TableHead>Gần nhất</TableHead><TableHead /></TableRow></TableHeader>
                <TableBody>
                  {devices.length === 0 && <TableRow><TableCell colSpan={5} className="text-muted-foreground">Chưa có thiết bị.</TableCell></TableRow>}
                  {devices.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="font-mono text-xs">{d.androidIdHash.slice(0, 12)}…</TableCell>
                      <TableCell>{d.appVersion ?? "—"}</TableCell>
                      <TableCell>{formatDate(d.firstSeen)}</TableCell>
                      <TableCell>{formatDate(d.lastSeen)}</TableCell>
                      <TableCell className="text-right">
                        <ActionButton label="Gỡ" size="xs" variant="destructive" action={revokeDeviceAction.bind(null, u.id, d.id)}
                          confirm="Máy này bị đăng xuất và nhường chỗ cho máy khác." />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="orders">
          <Card>
            <CardContent>
              <Table>
                <TableHeader><TableRow><TableHead>Gói</TableHead><TableHead>Nước</TableHead><TableHead>Số tiền</TableHead><TableHead>Trạng thái</TableHead><TableHead>Tạo lúc</TableHead><TableHead>Thanh toán</TableHead></TableRow></TableHeader>
                <TableBody>
                  {u.orders.length === 0 && <TableRow><TableCell colSpan={6} className="text-muted-foreground">Chưa có đơn.</TableCell></TableRow>}
                  {u.orders.map((o) => (
                    <TableRow key={o.id}>
                      <TableCell>{planName(o.plan.name)}</TableCell>
                      <TableCell>{flag(o.country)}</TableCell>
                      <TableCell className="tabular-nums">{formatMoney(Number(o.amount), o.currency)}</TableCell>
                      <TableCell><Badge variant={ORDER_STATUS[o.status].variant}>{ORDER_STATUS[o.status].label}</Badge></TableCell>
                      <TableCell>{formatDate(o.createdAt)}</TableCell>
                      <TableCell>{formatDate(o.paidAt)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="referrals">
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Người đã giới thiệu</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableBody>
                    {u.referrals.length === 0 && <TableRow><TableCell className="text-muted-foreground">Chưa có.</TableCell></TableRow>}
                    {u.referrals.map((r) => <TableRow key={r.id}><TableCell>{r.email}</TableCell><TableCell className="text-right">{formatDate(r.createdAt)}</TableCell></TableRow>)}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Ngày thưởng đã nhận</CardTitle></CardHeader>
              <CardContent>
                <Table>
                  <TableBody>
                    {u.rewards.length === 0 && <TableRow><TableCell className="text-muted-foreground">Chưa có.</TableCell></TableRow>}
                    {u.rewards.map((r) => (
                      <TableRow key={r.id}><TableCell>+{r.daysAwarded} ngày</TableCell><TableCell>{r.source === "ORDER" ? "Đơn hàng" : "Mã"}</TableCell><TableCell className="text-right">{formatDate(r.createdAt)}</TableCell></TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </>
  );
}
