"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { savePlanAction } from "@/app/admin/(panel)/plans/actions";

const LANGS = [["vi", "Tiếng Việt"], ["en", "English"], ["th", "ไทย"], ["lo", "ລາວ"]] as const;
const CURRENCIES = [["VND", "₫, đồng"], ["THB", "฿, baht"], ["LAK", "₭, kip"], ["USD", "$, cent (499 = $4.99)"]] as const;

export type PlanFormValue = {
  id?: string; code: string; name: Record<string, string>; days: number; active: boolean; sort: number;
  prices: { currency: string; amount: number }[];
};

const EMPTY: PlanFormValue = { code: "", name: { vi: "", en: "", th: "", lo: "" }, days: 30, active: true, sort: 10, prices: [] };

/** Add or edit a plan: names in the four languages, days (or lifetime), a price per currency (empty = not sold there). */
export function PlanForm({ plan, trigger }: { plan?: PlanFormValue; trigger: string }) {
  const start0 = plan ?? EMPTY;
  const [open, setOpen] = useState(false);
  const [v, setV] = useState(start0);
  const [lifetime, setLifetime] = useState(start0.days === -1);
  const [prices, setPrices] = useState<Record<string, string>>(Object.fromEntries(start0.prices.map((p) => [p.currency, String(p.amount)])));
  const [pending, start] = useTransition();

  const submit = () => start(async () => {
    const r = await savePlanAction({
      ...v, id: plan?.id, days: lifetime ? -1 : Number(v.days), sort: Number(v.sort),
      name: { vi: v.name.vi, en: v.name.en, th: v.name.th, lo: v.name.lo },
      prices: Object.entries(prices).filter(([, a]) => a.trim() !== "").map(([currency, a]) => ({ currency: currency as "VND", amount: Number(a) })),
    });
    (r.ok ? toast.success : toast.error)(r.message);
    if (r.ok) setOpen(false);
  });

  return (
    <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) setV(start0); }}>
      <DialogTrigger render={<Button size="sm" variant={plan ? "outline" : "default"} />}>{trigger}</DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{plan ? "Sửa gói" : "Thêm gói"}</DialogTitle>
          <DialogDescription>Loại tiền để trống thì gói không hiện cho người dùng ngôn ngữ đó.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-1.5"><Label htmlFor="p-code">Mã gói</Label><Input id="p-code" value={v.code} onChange={(e) => setV({ ...v, code: e.target.value })} placeholder="month" /></div>
            <div className="grid gap-1.5"><Label htmlFor="p-sort">Thứ tự</Label><Input id="p-sort" type="number" value={v.sort} onChange={(e) => setV({ ...v, sort: Number(e.target.value) })} /></div>
          </div>
          <div className="grid gap-1.5">
            <Label>Tên gói</Label>
            {LANGS.map(([code, label]) => (
              <Input key={code} aria-label={`Tên gói (${label})`} placeholder={label} value={v.name[code] ?? ""} onChange={(e) => setV({ ...v, name: { ...v.name, [code]: e.target.value } })} />
            ))}
          </div>
          <div className="grid grid-cols-2 items-end gap-3">
            <div className="grid gap-1.5"><Label htmlFor="p-days">Số ngày</Label><Input id="p-days" type="number" min={1} disabled={lifetime} value={lifetime ? "" : v.days} onChange={(e) => setV({ ...v, days: Number(e.target.value) })} /></div>
            <label className="flex h-8 items-center gap-2 text-sm"><input type="checkbox" checked={lifetime} onChange={(e) => setLifetime(e.target.checked)} /> Vĩnh viễn</label>
          </div>
          <div className="grid gap-1.5">
            <Label>Giá</Label>
            {CURRENCIES.map(([c, hint]) => (
              <div key={c} className="grid grid-cols-[3.5rem_1fr] items-center gap-2">
                <span className="text-sm font-medium">{c}</span>
                <Input type="number" min={0} aria-label={`Giá ${c}`} placeholder={hint} value={prices[c] ?? ""} onChange={(e) => setPrices({ ...prices, [c]: e.target.value })} />
              </div>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={v.active} onChange={(e) => setV({ ...v, active: e.target.checked })} /> Đang bán</label>
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Hủy</DialogClose>
          <Button disabled={pending} onClick={submit}>Lưu</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
