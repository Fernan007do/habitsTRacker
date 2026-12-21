"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatMinutes, type DayRow } from "@/lib/screen-time";

const AXIS = { fill: "var(--muted-foreground)", fontSize: 11 };
/** Paleta categórica en orden fijo (validada). Nunca se repite: la 6.ª plataforma en adelante va a "Otras". */
export const SERIES = ["var(--series-1)", "var(--series-2)", "var(--series-3)", "var(--series-4)", "var(--series-5)"];

export type ScreenSeries = { key: string; name: string; limit: number | null; weekAvg: number | null };

function Compare({ label, now, before }: { label: string; now: number | null; before: number | null }) {
  const diff = now !== null && before !== null ? now - before : null;
  return (
    <div className="rounded-xl bg-foreground/5 p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-lg font-semibold tabular-nums">{now === null ? "—" : formatMinutes(now)}</p>
      <p className="flex items-center gap-1 text-xs tabular-nums text-muted-foreground">
        {diff === null ? (
          "sin datos para comparar"
        ) : diff === 0 ? (
          "igual que antes"
        ) : (
          <>
            {diff < 0 ? (
              <ArrowDown className="size-3.5 text-emerald-500" aria-label="Menos" />
            ) : (
              <ArrowUp className="size-3.5 text-red-400" aria-label="Más" />
            )}
            {formatMinutes(Math.abs(diff))} {diff < 0 ? "menos" : "más"} por día
          </>
        )}
      </p>
    </div>
  );
}

export function ScreenTimeChart({
  rows,
  series,
  totalLimit,
  comparisons,
}: {
  rows: DayRow[];
  series: ScreenSeries[];
  totalLimit: number | null;
  comparisons: { thisWeek: number | null; lastWeek: number | null; thisMonth: number | null; lastMonth: number | null };
}) {
  if (!rows.some((r) => r.hasData)) {
    return (
      <p className="rounded-xl bg-foreground/5 px-3 py-3 text-sm text-muted-foreground">
        Todavía no cargaste tiempo de pantalla esta semana. Hacelo desde la pantalla Hoy.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2">
        <Compare label="Promedio diario · semana" now={comparisons.thisWeek} before={comparisons.lastWeek} />
        <Compare label="Promedio diario · mes" now={comparisons.thisMonth} before={comparisons.lastMonth} />
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {series.map((s, i) => (
          <span key={s.key} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: SERIES[i] }} />
            {s.name}
          </span>
        ))}
        {totalLimit !== null && (
          <span className="flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-foreground/60" />
            Límite total
          </span>
        )}
      </div>

      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 8, right: 4, left: -16, bottom: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} />
            <YAxis tick={AXIS} tickLine={false} axisLine={false} allowDecimals={false} width={40} />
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
              formatter={(v, name) => [formatMinutes(Number(v)), name]}
            />
            {totalLimit !== null && (
              <ReferenceLine y={totalLimit} stroke="var(--foreground)" strokeOpacity={0.6} strokeDasharray="4 4" />
            )}
            {series.map((s, i) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                name={s.name}
                stackId="pantalla"
                fill={SERIES[i]}
                stroke="var(--card)"
                strokeWidth={1}
                maxBarSize={28}
                radius={i === series.length - 1 ? [4, 4, 0, 0] : 0}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Vista de tabla: promedio por plataforma contra su límite. */}
      <table className="w-full text-sm">
        <caption className="sr-only">Promedio diario por plataforma esta semana</caption>
        <thead>
          <tr className="text-left text-xs text-muted-foreground">
            <th className="pb-1 font-normal">Plataforma</th>
            <th className="pb-1 text-right font-normal">Prom. semana</th>
            <th className="pb-1 text-right font-normal">Límite</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {series.map((s, i) => {
            const over = s.limit !== null && s.weekAvg !== null && s.weekAvg > s.limit;
            return (
              <tr key={s.key}>
                <td className="py-2">
                  <span className="flex items-center gap-2">
                    <span className="size-2.5 rounded-sm" style={{ background: SERIES[i] }} />
                    {s.name}
                  </span>
                </td>
                <td className={`py-2 text-right tabular-nums ${over ? "font-semibold text-red-400" : ""}`}>
                  {s.weekAvg === null ? "—" : formatMinutes(s.weekAvg)}
                  {over && " ↑"}
                </td>
                <td className="py-2 text-right text-muted-foreground tabular-nums">
                  {s.limit === null ? "—" : formatMinutes(s.limit)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
