"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { saveCountryAction } from "@/app/admin/(panel)/countries/actions";

const CURRENCIES = ["VND", "THB", "LAK", "USD"] as const;
export type CountryFormValue = { code: string; name: string; currency: (typeof CURRENCIES)[number]; active: boolean; isDefault: boolean; sort: number };
const EMPTY: CountryFormValue = { code: "", name: "", currency: "USD", active: true, isDefault: false, sort: 10 };

/** Add or edit a market: ISO code, name as the app shows it, currency, on/off, default. */
export function CountryForm({ country, trigger }: { country?: CountryFormValue; trigger: string }) {
  const start0 = country ?? EMPTY;
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(start0);
  const [pending, start] = useTransition();
  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setV(start0); }}>
      <DialogTrigger render={<Button size="sm" variant={country ? "outline" : "default"} />}>{trigger}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{country ? "Sửa quốc gia" : "Thêm quốc gia"}</DialogTitle>
          <DialogDescription>Tên hiện trong app nên viết bằng tiếng nước đó (Việt Nam, ประเทศไทย, ລາວ).</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="c-code">Mã (ISO)</Label>
              <Input id="c-code" value={v.code} disabled={!!country} maxLength={2} placeholder="VN"
                onChange={(e) => setV({ ...v, code: e.target.value.toUpperCase() })} />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="c-sort">Thứ tự</Label>
              <Input id="c-sort" type="number" value={v.sort} onChange={(e) => setV({ ...v, sort: Number(e.target.value) })} />
            </div>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="c-name">Tên</Label>
            <Input id="c-name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="c-currency">Loại tiền</Label>
            <select id="c-currency" className="h-8 rounded-lg border bg-background px-2 text-sm" value={v.currency}
              onChange={(e) => setV({ ...v, currency: e.target.value as CountryFormValue["currency"] })}>
              {CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} /> Đang bán</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.isDefault} onChange={(e) => setV({ ...v, isDefault: e.target.checked })} /> Nước mặc định (cho người dùng ở nước chưa cấu hình)</label>
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Hủy</DialogClose>
          <Button disabled={pending} onClick={() => start(async () => {
            const r = await saveCountryAction(v);
            (r.ok ? toast.success : toast.error)(r.message);
            if (r.ok) setOpen(false);
          })}>Lưu</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
