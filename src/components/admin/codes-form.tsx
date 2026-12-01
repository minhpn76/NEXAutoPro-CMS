"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createCodesAction } from "@/app/admin/(panel)/codes/actions";

/** Makes a batch of codes and shows them to copy. */
export function CodesForm() {
  const [days, setDays] = useState("30");
  const [lifetime, setLifetime] = useState(false);
  const [count, setCount] = useState("10");
  const [prefix, setPrefix] = useState("NEX");
  const [made, setMade] = useState<string[]>([]);
  const [pending, start] = useTransition();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Tạo mã</CardTitle>
        <CardDescription>Mỗi mã dùng một lần, cộng số ngày vào tài khoản nhập nó.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="grid gap-1.5"><Label htmlFor="c-days">Số ngày</Label><Input id="c-days" type="number" min={1} disabled={lifetime} value={lifetime ? "" : days} onChange={(e) => setDays(e.target.value)} /></div>
          <label className="flex items-end gap-2 pb-2 text-sm"><input type="checkbox" checked={lifetime} onChange={(e) => setLifetime(e.target.checked)} /> Vĩnh viễn</label>
          <div className="grid gap-1.5"><Label htmlFor="c-count">Số lượng</Label><Input id="c-count" type="number" min={1} max={500} value={count} onChange={(e) => setCount(e.target.value)} /></div>
          <div className="grid gap-1.5"><Label htmlFor="c-prefix">Tiền tố</Label><Input id="c-prefix" value={prefix} onChange={(e) => setPrefix(e.target.value)} /></div>
        </div>
        <div>
          <Button disabled={pending} onClick={() => start(async () => {
            const r = await createCodesAction({ days: lifetime ? -1 : Number(days), count: Number(count), prefix });
            (r.ok ? toast.success : toast.error)(r.message);
            if (r.codes) setMade(r.codes);
          })}>Tạo mã</Button>
        </div>
        {made.length > 0 && (
          <div className="grid gap-2">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Mã vừa tạo</span>
              <Button size="xs" variant="outline" onClick={() => { navigator.clipboard.writeText(made.join("\n")); toast.success("Đã chép"); }}>Chép tất cả</Button>
            </div>
            <pre className="max-h-48 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs">{made.join("\n")}</pre>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
