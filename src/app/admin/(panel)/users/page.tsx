import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageTitle } from "@/components/admin/page-title";
import { Pager } from "@/components/admin/pager";
import { listUsers, type UserStatus } from "@/lib/admin/users";
import { userBadge } from "@/lib/admin/labels";
import { formatDate } from "@/lib/format";

const FILTERS: [UserStatus | undefined, string][] = [
  [undefined, "Tất cả"], ["trial", "Dùng thử"], ["vip", "VIP"], ["lifetime", "Vĩnh viễn"], ["expired", "Hết hạn"], ["blocked", "Bị khóa"],
];
const PAGE_SIZE = 25;

export default async function UsersPage({ searchParams }: PageProps<"/admin/users">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q : undefined;
  const status = FILTERS.find(([s]) => s === sp.status)?.[0];
  const page = Math.max(1, Number(sp.page) || 1);
  const { rows, total } = await listUsers({ q, status, page, pageSize: PAGE_SIZE });
  const link = (s?: string) => "?" + new URLSearchParams({ ...(q && { q }), ...(s && { status: s }) });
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
              <Input name="q" defaultValue={q} placeholder="Tìm theo email" className="w-60" />
              <Button type="submit" variant="outline">Tìm</Button>
            </form>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email</TableHead><TableHead>Trạng thái</TableHead><TableHead>Hết hạn</TableHead>
                <TableHead>Thiết bị</TableHead><TableHead>Đăng ký</TableHead><TableHead>Cách</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 && <TableRow><TableCell colSpan={6} className="text-muted-foreground">Không có ai.</TableCell></TableRow>}
              {rows.map((u) => {
                const badge = userBadge(u.license, u.blockedAt);
                return (
                  <TableRow key={u.id}>
                    <TableCell><Link className="font-medium hover:underline" href={`/admin/users/${u.id}`}>{u.email}</Link></TableCell>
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
          <Pager page={page} pageSize={PAGE_SIZE} total={total} params={{ q, status }} />
        </CardContent>
      </Card>
    </>
  );
}
