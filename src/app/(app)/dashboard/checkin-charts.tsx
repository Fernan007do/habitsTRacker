"use client";

import Link from "next/link";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { CheckinPoint } from "@/lib/stats/series";

const AXIS = { fill: "var(--muted-foreground)", fontSize: 11 };
const TOOLTIP = {
  contentStyle: {
    background: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    color: "var(--popover-foreground)",
    fontSize: 12,
  },
  labelStyle: { color: "var(--muted-foreground)" },
};

/**
 * Dos gráficos alineados (mismo eje X) en lugar de uno con dos escalas:
 * arriba energía y ánimo (1–5), abajo el % cumplido (0–100).
 */
export function CheckinCharts({ points }: { points: CheckinPoint[] }) {
  const hasCheckins = points.some((p) => p.energy !== null || p.mood !== null);

  return (
    <div className="space-y-5">
      {hasCheckins ? (
        <div>
          <div className="mb-2 flex items-center gap-4 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded-full" style={{ background: "var(--series-1)" }} />
              Energía
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-0.5 w-4 rounded-full border-t-2 border-dashed" style={{ borderColor: "var(--series-2)" }} />
              Ánimo
            </span>
          </div>
          <div className="h-40">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={points} syncId="checkins" margin={{ top: 8, right: 4, left: -28, bottom: 8 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="label" hide />
                <YAxis domain={[1, 5]} ticks={[1, 3, 5]} interval={0} tick={AXIS} tickLine={false} axisLine={false} />
                <Tooltip {...TOOLTIP} />
                <Line
                  type="linear"
                  dataKey="energy"
                  name="Energía"
                  stroke="var(--series-1)"
                  strokeWidth={2}
                  dot={{ r: 2.5 }}
                  connectNulls
                />
                <Line
                  type="linear"
                  dataKey="mood"
                  name="Ánimo"
                  stroke="var(--series-2)"
                  strokeWidth={2}
                  strokeDasharray="5 3"
                  dot={{ r: 2.5 }}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : (
        <p className="rounded-xl bg-foreground/5 px-3 py-3 text-sm text-muted-foreground">
          Todavía no cargaste check-ins. Hacelo al final de la pantalla{" "}
          <Link href="/hoy" className="underline underline-offset-4">
            Hoy
          </Link>{" "}
          para ver cómo se relacionan tu energía y tu ánimo con lo que cumplís.
        </p>
      )}

      <div>
        <p className="mb-2 text-xs text-muted-foreground">% cumplido</p>
        <div className="h-32">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} syncId="checkins" margin={{ top: 4, right: 4, left: -28, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="label" tick={AXIS} tickLine={false} axisLine={false} minTickGap={24} />
              <YAxis domain={[0, 100]} ticks={[0, 50, 100]} tick={AXIS} tickLine={false} axisLine={false} />
              <Tooltip {...TOOLTIP} formatter={(v) => [`${v}%`, "Cumplido"]} />
              <Line
                type="linear"
                dataKey="pct"
                name="Cumplido"
                stroke="var(--series-good)"
                strokeWidth={2}
                dot={false}
                connectNulls
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
