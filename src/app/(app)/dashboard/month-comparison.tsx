import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import type { HabitSummary } from "@/lib/stats/dashboard";

const pct = (n: number | null) => (n === null ? "—" : `${Math.round(n * 100)}%`);

function Delta({ points }: { points: number | null }) {
  if (points === null) {
    return <span className="w-20 text-right text-xs text-muted-foreground">sin datos</span>;
  }
  if (points === 0) {
    return (
      <span className="flex w-20 items-center justify-end gap-1 text-xs text-muted-foreground">
        <Minus className="size-3.5" /> igual
      </span>
    );
  }
  const up = points > 0;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <span
      className={`flex w-20 items-center justify-end gap-0.5 text-xs font-semibold tabular-nums ${
        up ? "text-emerald-500" : "text-red-400"
      }`}
    >
      <Icon className="size-3.5" />
      {up ? "+" : "−"}
      {Math.abs(points)} pts
    </span>
  );
}

export function MonthComparisonList({ habits }: { habits: HabitSummary[] }) {
  const rows = habits.filter((h) => h.month.current !== null || h.month.previous !== null);
  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">Todavía no hay datos de este mes.</p>;
  }
  return (
    <div>
      <div className="mb-1 flex gap-3 text-[11px] text-muted-foreground">
        <span className="flex-1" />
        <span className="w-12 text-right">antes</span>
        <span className="w-12 text-right">ahora</span>
        <span className="w-20" />
      </div>
      <ul className="divide-y divide-border">
        {rows.map((h) => (
          <li key={h.id} className="flex items-center gap-3 py-2.5">
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: h.color }} />
            <span className="min-w-0 flex-1 truncate text-sm">{h.name}</span>
            <span className="w-12 text-right text-xs text-muted-foreground tabular-nums">
              {pct(h.month.previous)}
            </span>
            <span className="w-12 text-right text-sm font-semibold tabular-nums">{pct(h.month.current)}</span>
            <Delta points={h.month.deltaPoints} />
          </li>
        ))}
      </ul>
    </div>
  );
}
