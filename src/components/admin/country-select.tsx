"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import type { ActionResult } from "@/lib/admin/action";

/** A country picker that saves as soon as it changes. */
export function CountrySelect({ value, countries, action }: {
  value: string; countries: { code: string; label: string }[]; action: (code: string) => Promise<ActionResult>;
}) {
  const [pending, start] = useTransition();
  return (
    <select aria-label="Quốc gia" disabled={pending} defaultValue={value} className="h-8 rounded-lg border bg-background px-2 text-sm"
      onChange={(e) => {
        const code = e.target.value;
        start(async () => {
          const r = await action(code);
          (r.ok ? toast.success : toast.error)(r.message);
        });
      }}>
      {!value && <option value="">—</option>}
      {countries.map((c) => <option key={c.code} value={c.code}>{c.label}</option>)}
    </select>
  );
}
