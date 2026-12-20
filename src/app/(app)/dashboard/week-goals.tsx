import { Check } from "lucide-react";
import { ProgressBar } from "@/components/progress-ring";
import { formatValue } from "@/lib/habits";
import type { DashboardData } from "@/lib/stats/dashboard";

export function WeekGoals({ goals }: { goals: DashboardData["weekGoals"] }) {
  if (goals.length === 0) {
    return <p className="text-sm text-muted-foreground">No tenés metas semanales.</p>;
  }
  // Primero lo que falta, después lo cumplido.
  const sorted = [...goals].sort(
    (a, b) => Number(a.current >= a.target) - Number(b.current >= b.target),
  );
  return (
    <ul className="space-y-3.5">
      {sorted.map((g) => {
        const met = g.current >= g.target;
        const fmt = (n: number) => (g.unit ? formatValue(n, g.unit) : String(n));
        return (
          <li key={g.habitId} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="truncate">{g.name}</span>
              <span className="flex shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground">
                {met && <Check className="size-3.5 text-emerald-500" aria-label="Cumplida" />}
                <span className={met ? "font-semibold text-foreground" : ""}>{fmt(g.current)}</span>
                <span>/ {fmt(g.target)}</span>
              </span>
            </div>
            <ProgressBar value={g.target ? g.current / g.target : 0} color={g.color} />
          </li>
        );
      })}
    </ul>
  );
}
