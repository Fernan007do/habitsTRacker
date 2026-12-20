import { Flame, ShieldCheck, Trophy } from "lucide-react";
import type { HabitSummary } from "@/lib/stats/dashboard";

export function StreaksList({ habits }: { habits: HabitSummary[] }) {
  const sorted = [...habits].sort(
    (a, b) => b.streak.current - a.streak.current || b.streak.best - a.streak.best,
  );
  return (
    <ul className="divide-y divide-border">
      {sorted.map((h) => {
        const Icon = h.kind === "negative" ? ShieldCheck : Flame;
        const active = h.streak.current > 0;
        return (
          <li key={h.id} className="flex items-center gap-3 py-2.5">
            <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: h.color }} />
            <span className="min-w-0 flex-1 truncate text-sm">{h.name}</span>
            <span
              className="flex items-center gap-1 text-sm font-semibold tabular-nums"
              aria-label={`Racha actual: ${h.streak.current} ${h.streak.unit}`}
            >
              <Icon
                className={
                  active
                    ? h.kind === "negative"
                      ? "size-4 text-emerald-400"
                      : "size-4 text-orange-400"
                    : "size-4 text-muted-foreground/40"
                }
              />
              {h.streak.current}
              <span className="text-xs font-normal text-muted-foreground">{h.streak.unit}</span>
            </span>
            <span
              className="flex w-14 items-center justify-end gap-1 text-xs text-muted-foreground tabular-nums"
              aria-label={`Récord: ${h.streak.best}`}
              title="Récord"
            >
              <Trophy className="size-3.5" />
              {h.streak.best}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
