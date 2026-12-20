"use client";

import { useEffect, useMemo, useRef } from "react";
import Link from "next/link";
import { ListChecks, ShieldCheck } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-header";
import { ProgressRing } from "@/components/progress-ring";
import { celebrate } from "@/lib/celebrate";
import { formatLongDate } from "@/lib/dates";
import {
  dayProgress,
  periodProgress,
  todayState,
  type LogLite,
  type PauseLite,
  type TodayState,
} from "@/lib/habits";
import type { Category, Habit } from "@/lib/supabase/types";
import { BooleanHabitRow, NegativeHabitRow, QuantityHabitRow } from "./habit-rows";
import { useTodayLogs } from "./use-today-logs";

type Props = {
  today: string;
  habits: Habit[];
  categories: Category[];
  logs: LogLite[];
  pauses: PauseLite[];
};

export function TodayBoard({ today, habits, categories, logs, pauses }: Props) {
  const { logs: todayLogs, setLog } = useTodayLogs(today, logs);

  const allLogs = useMemo(
    () => [...logs.filter((l) => l.date < today), ...Object.values(todayLogs)],
    [logs, today, todayLogs],
  );

  const states = useMemo(() => {
    const map = new Map<string, TodayState>();
    for (const h of habits) map.set(h.id, todayState(h, todayLogs[h.id], today, pauses));
    return map;
  }, [habits, todayLogs, today, pauses]);

  const progress = dayProgress([...states.values()]);
  const ratio = progress.total ? progress.done / progress.total : 0;
  const complete = progress.total > 0 && progress.done === progress.total;

  // Festejo grande al completar el día (solo en la transición, no al cargar).
  const wasComplete = useRef(complete);
  useEffect(() => {
    if (complete && !wasComplete.current) void celebrate(null, "#FBBF24", true);
    wasComplete.current = complete;
  }, [complete]);

  const positives = habits.filter(
    (h) => h.kind === "positive" && !h.auto_source && states.get(h.id)?.scheduled,
  );
  const negatives = habits.filter((h) => h.kind === "negative" && !h.auto_source);

  const groups = categories
    .map((c) => ({ category: c, items: positives.filter((h) => h.category_id === c.id) }))
    .filter((g) => g.items.length > 0);

  if (habits.length === 0) {
    return (
      <>
        <PageHeader title="Hoy" subtitle={formatLongDate(today)} />
        <EmptyState icon={<ListChecks className="size-6" />} title="Todavía no tenés hábitos">
          Creá el primero en{" "}
          <Link href="/ajustes/habitos" className="underline underline-offset-4">
            Ajustes → Hábitos
          </Link>
          .
        </EmptyState>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Hoy"
        subtitle={formatLongDate(today)}
        action={
          <ProgressRing value={ratio} color={complete ? "#FBBF24" : "#34D399"}>
            <span className="text-sm font-semibold tabular-nums" aria-label="Progreso del día">
              {progress.done}/{progress.total}
              {complete && " ✓"}
            </span>
          </ProgressRing>
        }
      />

      {complete && (
        <p className="mb-6 rounded-2xl bg-amber-300/10 px-4 py-3 text-center text-sm font-medium text-amber-700 ring-1 ring-amber-300/20 dark:text-amber-200">
          ¡Día completo! Todo tildado.
        </p>
      )}

      <div className="space-y-7">
        {groups.map(({ category, items }) => (
          <section key={category.id} aria-labelledby={`cat-${category.id}`}>
            <h2
              id={`cat-${category.id}`}
              className="mb-2 flex items-center gap-2 px-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase"
            >
              <span className="size-2 rounded-full" style={{ backgroundColor: category.color }} />
              {category.name}
            </h2>
            <ul className="space-y-2">
              {items.map((habit) => {
                const state = states.get(habit.id)!;
                const period =
                  habit.target_period === "daily"
                    ? null
                    : periodProgress(habit, allLogs, today);
                const Row = habit.measure === "quantity" ? QuantityHabitRow : BooleanHabitRow;
                return (
                  <li key={habit.id}>
                    <Row
                      habit={habit}
                      color={category.color}
                      state={state}
                      period={period}
                      onChange={(change) => setLog(habit.id, change)}
                    />
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        {negatives.length > 0 && (
          <section aria-labelledby="cat-evitar">
            <h2
              id="cat-evitar"
              className="mb-2 flex items-center gap-2 px-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase"
            >
              <ShieldCheck className="size-3.5 text-red-400" />
              A evitar
            </h2>
            <ul className="space-y-2">
              {negatives.map((habit) => (
                <li key={habit.id}>
                  <NegativeHabitRow
                    habit={habit}
                    state={states.get(habit.id)!}
                    onChange={(change) => setLog(habit.id, change)}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
