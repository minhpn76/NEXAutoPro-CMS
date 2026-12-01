import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageTitle } from "@/components/admin/page-title";
import { Pager } from "@/components/admin/pager";
import { listUsers, type UserStatus } from "@/lib/admin/users";
import { flag, userBadge } from "@/lib/admin/labels";
import { prisma } from "@/lib/db";
import { formatDate } from "@/lib/format";

const FILTERS: [UserStatus | undefined, string][] = [
  [undefined, "Tất cả"], ["trial", "Dùng thử"], ["vip", "VIP"], ["lifetime", "Vĩnh viễn"], ["expired", "Hết hạn"], ["blocked", "Bị khóa"],
];
const PAGE_SIZE = 25;

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : undefined;
  const status = FILTERS.find(([s]) => s === sp.status)?.[0];
  const country = typeof sp.country === "string" && /^[A-Z]{2}$/.test(sp.country) ? sp.country : undefined;
  const page = Math.max(1, Number(sp.page) || 1);
  const [{ rows, total }, countries] = await Promise.all([
    listUsers({ q, status, country, page, pageSize: PAGE_SIZE }),
    prisma.country.findMany({ orderBy: [{ sort: "asc" }, { code: "asc" }] }),
  ]);
  const link = (s?: string) => "?" + new URLSearchParams({ ...(q && { q }), ...(s && { status: s }), ...(country && { country }) });
  return (
    <>
      <PageTitle title="Người dùng" description="Tài khoản của app, mới nhất trước." />
      <Card>
        <CardContent className="grid gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1">
              {FILTERS.map(([s, label]) => (
                <Button nativeButton={false} key={label} size="sm" variant={s === status ? "default" : "ghost"} render={<Link href={link(s)} />}>{label}</Button>
              ))}
            </div>
            <form className="flex gap-2">
              {status && <input type="hidden" name="status" value={status} />}
              <select name="country" defaultValue={country ?? ""} aria-label="Quốc gia" className="h-8 rounded-lg border bg-background px-2 text-sm">
                <option value="">Mọi nước</option>
                {countries.map((c) => <option key={c.code} value={c.code}>{flag(c.code)} {c.name}</option>)}
              </select>
              <Input name="q" defaultValue={q} placeholder="Tìm theo email" className="w-60" />
              <Button type="submit" variant="outline">Tìm</Button>
            </form>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email</TableHead><TableHead>Nước</TableHead><TableHead>Trạng thái</TableHead><TableHead>Hết hạn</TableHead>
                <TableHead>Thiết bị</TableHead><TableHead>Đăng ký</TableHead><TableHead>Cách</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <TableRow><TableCell colSpan={7} className="text-muted-foreground">Không có ai.</TableCell></TableRow>}
              {rows.map((u) => {
                const badge = userBadge(u.license, u.blockedAt);
                return (
                  <TableRow key={u.id}>
                    <TableCell><Link className="font-medium hover:underline" href={`/admin/users/${u.id}`}>{u.email}</Link></TableCell>
                    <TableCell title={u.country ?? ""}>{flag(u.country)}</TableCell>
                    <TableCell><Badge variant={badge.variant}>{badge.label}</Badge></TableCell>
                    <TableCell>{u.license?.lifetime ? "—" : formatDate(u.license?.expiresAt)}</TableCell>
                    <TableCell className="tabular-nums">{u._count.devices}</TableCell>
                    <TableCell>{formatDate(u.createdAt)}</TableCell>
                    <TableCell>{u.googleSub ? "Google" : "Email"}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <Pager page={page} pageSize={PAGE_SIZE} total={total} params={{ q, status, country }} />
        </CardContent>
      </Card>
    </>
  );
}
