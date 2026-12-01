"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import type { ActionResult } from "@/lib/admin/action";

/** A button opening a dialog that asks for one whole number, then runs [action] with it. */
export function NumberDialog({ label, field, description, initial, action }: {
  label: string; field: string; description?: string; initial: number; action: (n: number) => Promise<ActionResult>;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(String(initial));
  const [pending, start] = useTransition();
  const n = Number(value);
  const valid = Number.isInteger(n) && n > 0;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button size="sm" />}>{label}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <div className="grid gap-2">
          <Label htmlFor="n">{field}</Label>
          <Input id="n" type="number" min={1} value={value} onChange={(e) => setValue(e.target.value)} />
        </div>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Hủy</DialogClose>
          <Button disabled={!valid || pending} onClick={() => start(async () => {
            const r = await action(n);
            (r.ok ? toast.success : toast.error)(r.message);
            if (r.ok) setOpen(false);
          })}>Lưu</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
