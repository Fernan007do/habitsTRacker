"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { NativeSelect } from "@/components/native-select";
import { formatValue } from "@/lib/habits";
import type { DashboardData } from "@/lib/stats/dashboard";

const AXIS = { fill: "var(--muted-foreground)", fontSize: 11 };

export function MonthlyChart({ habits }: { habits: DashboardData["quantityHabits"] }) {
  const initial = habits.find((h) => /predicaci/i.test(h.name)) ?? habits[0];
  const [id, setId] = useState(initial.id);
  const habit = habits.find((h) => h.id === id) ?? initial;
  const current = habit.totals.at(-1)?.value ?? 0;
  const fmt = (n: number) => formatValue(n, habit.unit);

  return (
    <div className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-xs text-muted-foreground">Este mes</p>
          <p className="text-2xl font-semibold tabular-nums">{fmt(current)}</p>
        </div>
        {habits.length > 1 && (
          <NativeSelect
            aria-label="Hábito"
            value={id}
            onChange={(e) => setId(e.target.value)}
            className="w-44"
          >
            {habits.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </NativeSelect>
        )}
      </div>

      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={habit.totals} margin={{ top: 4, right: 0, left: -18, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} interval={0} fontSize={10} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} width={44} />
            <Tooltip
              cursor={{ fill: "color-mix(in oklch, var(--foreground) 6%, transparent)" }}
              contentStyle={{
                background: "var(--popover)",
                border: "1px solid var(--border)",
                borderRadius: 12,
                color: "var(--popover-foreground)",
                fontSize: 12,
              }}
              labelStyle={{ color: "var(--muted-foreground)" }}
              formatter={(v) => [fmt(Number(v)), habit.name]}
            />
            <Bar dataKey="value" fill={habit.color} radius={[4, 4, 0, 0]} maxBarSize={22} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
