"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import type { ActionResult } from "@/lib/admin/action";

type Props = {
  action: () => Promise<ActionResult>;
  label: string;
  /** Asks first, with this sentence. */
  confirm?: string;
  variant?: "default" | "outline" | "secondary" | "destructive" | "ghost";
  size?: "default" | "sm" | "xs";
};

/** A button that runs a server action and reports it in a toast; optionally behind a confirm dialog. */
export function ActionButton({ action, label, confirm, variant = "outline", size = "sm" }: Props) {
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const run = () =>
    start(async () => {
      const r = await action();
      (r.ok ? toast.success : toast.error)(r.message);
      setOpen(false);
    });
  if (!confirm) return <Button variant={variant} size={size} disabled={pending} onClick={run}>{label}</Button>;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant={variant} size={size} />}>{label}</DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
          <DialogDescription>{confirm}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>Hủy</DialogClose>
          <Button variant={variant === "destructive" ? "destructive" : "default"} disabled={pending} onClick={run}>Xác nhận</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
