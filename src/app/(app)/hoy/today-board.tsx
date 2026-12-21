"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CalendarClock, ListChecks, ShieldCheck, Sun } from "lucide-react";
import { EmptyState, PageHeader } from "@/components/page-header";
import { ProgressRing } from "@/components/progress-ring";
import { celebrate } from "@/lib/celebrate";
import { formatLongDate } from "@/lib/dates";
import {
  compareChronological,
  dayProgress,
  formatTime,
  isSessionHabit,
  periodProgress,
  todayState,
  type LogLite,
  type PauseLite,
  type TodayState,
} from "@/lib/habits";
import type { CalendarPlan, Category, DailyCheckin, Habit } from "@/lib/supabase/types";
import { CheckinCard } from "./checkin-card";
import { ScreenTimeCard } from "./screen-time-card";
import { SlipNoteDialog } from "./slip-note-dialog";
import type { Entry, PlatformLite } from "@/lib/screen-time";
import { BooleanHabitRow, NegativeHabitRow, QuantityHabitRow } from "./habit-rows";
import { useTodayLogs } from "./use-today-logs";

type Props = {
  today: string;
  habits: Habit[];
  categories: Category[];
  logs: LogLite[];
  pauses: PauseLite[];
  checkin: Pick<DailyCheckin, "energy" | "mood" | "sleep_hours" | "note"> | null;
  banner: React.ReactNode;
  platforms: PlatformLite[];
  screenEntries: Entry[];
  screenHabitId: string | null;
  recentTriggers: string[];
  plans: Pick<CalendarPlan, "habit_id" | "event_title" | "start_time">[];
  syncNote: React.ReactNode;
  /** La copia guardada es de un día anterior (sin conexión): fecha de esa copia. */
  staleFrom?: string | null;
};

export function TodayBoard({
  today,
  habits: rawHabits,
  categories,
  logs,
  pauses,
  checkin,
  banner,
  platforms,
  screenEntries,
  screenHabitId,
  recentTriggers,
  plans,
  syncNote,
  staleFrom,
}: Props) {
  // Lo que el calendario planificó para hoy pasa a obligatorio, con la hora del evento.
  const planByHabit = useMemo(() => new Map(plans.map((p) => [p.habit_id, p])), [plans]);
  const habits = useMemo(
    () =>
      rawHabits.map((h) => {
        const plan = planByHabit.get(h.id);
        if (!plan || h.kind !== "positive") return h;
        return { ...h, plannedDates: new Set([today]), time_of_day: plan.start_time ?? h.time_of_day };
      }),
    [rawHabits, planByHabit, today],
  );
  const { logs: todayLogs, setLog } = useTodayLogs(today, logs);
  const [slipHabit, setSlipHabit] = useState<Habit | null>(null);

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

  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const positives = habits.filter(
    (h) => h.kind === "positive" && !h.auto_source && states.get(h.id)?.scheduled,
  );
  const negatives = habits.filter((h) => h.kind === "negative" && !h.auto_source);

  // 1) Lo obligatorio de hoy, en el orden en que se hace.
  const dueToday = positives.filter((h) => states.get(h.id)?.due).sort(compareChronological);

  // 2) El resto (metas semanales/mensuales flexibles). Los que ya cumplieron
  //    la meta del período bajan al final.
  const periodOf = (h: Habit) => periodProgress(h, allLogs, today);
  const flexible = positives
    .filter((h) => !states.get(h.id)?.due)
    .map((h) => ({ habit: h, period: periodOf(h) }))
    .sort((a, b) => {
      const aMet = a.period.current >= a.period.target ? 1 : 0;
      const bMet = b.period.current >= b.period.target ? 1 : 0;
      return aMet - bMet || compareChronological(a.habit, b.habit);
    });

  const renderRow = (habit: Habit, period: { current: number; target: number } | null) => {
    const category = categoryById.get(habit.category_id);
    const Row = habit.measure === "quantity" || isSessionHabit(habit) ? QuantityHabitRow : BooleanHabitRow;
    return (
      <li key={habit.id}>
        <Row
          habit={habit}
          color={category?.color ?? "#888"}
          categoryName={category?.name ?? ""}
          time={formatTime(habit.time_of_day)}
          planned={planByHabit.get(habit.id)?.event_title}
          state={states.get(habit.id)!}
          period={period}
          onChange={(change) => setLog(habit.id, change, habit.name)}
        />
      </li>
    );
  };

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

      {staleFrom ? (
        <p className="mb-6 rounded-2xl bg-card px-4 py-3 text-sm text-muted-foreground ring-1 ring-foreground/10">
          Sin conexión: tus datos son del {formatLongDate(staleFrom).toLowerCase()}. Lo que tildes hoy se guarda y
          se sincroniza cuando vuelva la señal.
        </p>
      ) : (
        banner
      )}

      {complete && (
        <p className="mb-6 rounded-2xl bg-amber-300/10 px-4 py-3 text-center text-sm font-medium text-amber-700 ring-1 ring-amber-300/20 dark:text-amber-200">
          ¡Día completo! Todo tildado.
        </p>
      )}

      <div className="space-y-8">
        {dueToday.length > 0 && (
          <section aria-labelledby="sec-hoy">
            <SectionTitle id="sec-hoy" icon={<Sun className="size-3.5 text-amber-300" />}>
              Para hoy
            </SectionTitle>
            <ul className="space-y-2">
              {dueToday.map((h) =>
                renderRow(h, h.target_period === "daily" ? null : periodOf(h)),
              )}
            </ul>
          </section>
        )}

        {flexible.length > 0 && (
          <section aria-labelledby="sec-flex">
            <SectionTitle id="sec-flex" icon={<CalendarClock className="size-3.5" />}>
              Cuando puedas
            </SectionTitle>
            <p className="-mt-1 mb-3 px-1 text-xs text-muted-foreground">
              Metas de la semana o del mes, sin día fijo. Si los hacés hoy, suman al día.
            </p>
            <ul className="space-y-2">{flexible.map(({ habit, period }) => renderRow(habit, period))}</ul>
          </section>
        )}

        {negatives.length > 0 && (
          <section aria-labelledby="cat-evitar">
            <SectionTitle id="cat-evitar" icon={<ShieldCheck className="size-3.5 text-red-400" />}>
              A evitar
            </SectionTitle>
            <ul className="space-y-2">
              {negatives.map((habit) => (
                <li key={habit.id}>
                  <NegativeHabitRow
                    habit={habit}
                    state={states.get(habit.id)!}
                    onChange={(change) => setLog(habit.id, change, habit.name)}
                    onOccurred={() => setSlipHabit(habit)}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}

        <ScreenTimeCard
          today={today}
          platforms={platforms}
          initialEntries={screenEntries}
          autoHabitId={screenHabitId}
        />

        <CheckinCard today={today} initial={checkin} />

        {syncNote}

        <SlipNoteDialog
          key={slipHabit?.id ?? "none"}
          habit={slipHabit}
          date={today}
          recentTriggers={recentTriggers}
          onClose={() => setSlipHabit(null)}
        />
      </div>
    </>
  );
}

function SectionTitle({
  id,
  icon,
  children,
}: {
  id: string;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <h2
      id={id}
      className="mb-2 flex items-center gap-2 px-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase"
    >
      {icon}
      {children}
    </h2>
  );
}
