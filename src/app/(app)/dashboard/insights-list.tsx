import { Lightbulb, TrendingDown, TrendingUp } from "lucide-react";
import type { Insight } from "@/lib/stats/insights";

const TONE = {
  good: {
    Icon: TrendingUp,
    className: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
    label: "Bien",
  },
  bad: {
    Icon: TrendingDown,
    className: "bg-red-500/15 text-red-600 dark:text-red-400",
    label: "Ojo",
  },
  neutral: {
    Icon: Lightbulb,
    className: "bg-amber-500/15 text-amber-600 dark:text-amber-300",
    label: "Dato",
  },
} as const;

export function InsightsList({ insights }: { insights: Insight[] }) {
  if (!insights.length) {
    return (
      <p className="rounded-xl bg-foreground/5 px-3 py-3 text-sm text-muted-foreground">
        Todavía no hay datos suficientes para sacar conclusiones. Con un par de
        semanas de registros empiezan a aparecer acá.
      </p>
    );
  }
  return (
    <ul className="space-y-2">
      {insights.map((i) => {
        const { Icon, className, label } = TONE[i.tone];
        return (
          <li
            key={i.key}
            className="flex items-start gap-3 rounded-xl bg-foreground/5 p-3"
          >
            <span
              className={`flex size-8 shrink-0 items-center justify-center rounded-full ${className}`}
            >
              <Icon className="size-4" aria-label={label} />
            </span>
            <p className="pt-1 text-sm leading-snug">{i.text}</p>
          </li>
        );
      })}
    </ul>
  );
}
