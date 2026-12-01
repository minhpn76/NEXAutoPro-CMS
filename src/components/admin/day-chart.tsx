"use client";

import { Area, AreaChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";

/** A 30-day area chart (one point per day, YYYY-MM-DD). */
export function DayChart({ data, label, color = "var(--primary)" }: { data: { day: string; count: number }[]; label: string; color?: string }) {
  const config = { count: { label, color } } satisfies ChartConfig;
  return (
    <ChartContainer config={config} className="h-56 w-full">
      <AreaChart data={data} margin={{ left: -20, right: 8 }}>
        <CartesianGrid vertical={false} />
        <XAxis dataKey="day" tickLine={false} axisLine={false} tickFormatter={(d: string) => d.slice(8, 10) + "/" + d.slice(5, 7)} minTickGap={24} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} />
        <ChartTooltip content={<ChartTooltipContent />} />
        <Area dataKey="count" type="monotone" fill="var(--color-count)" fillOpacity={0.25} stroke="var(--color-count)" strokeWidth={2} isAnimationActive={false} />
      </AreaChart>
    </ChartContainer>
  );
}
