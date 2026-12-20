/**
 * Rachas.
 * - Positivos diarios: días seguidos cumplidos.
 * - Metas semanales/mensuales: períodos seguidos que cumplieron la meta.
 * - A evitar: días limpio desde la última vez que pasó.
 * Las pausas, los días que no tocan y el período en curso sin terminar no cortan.
 * `never_miss_twice` tolera una falla aislada, pero no dos seguidas.
 */
import { eachDay, type ISODate } from "../dates";
import { isPausedOn, type PauseLite } from "../habits";
import type { StreakMode } from "../supabase/types";
import {
  evaluateDay,
  getLog,
  isHit,
  nextPeriod,
  periodActual,
  periodEnd,
  periodKey,
  type LogIndex,
  type StatsHabit,
} from "./core";

export type Step = "hit" | "miss" | "neutral";

export type StreakResult = {
  current: number;
  best: number;
  unit: "días" | "semanas" | "meses";
  /** Racha acumulada después de cada paso (clave: fecha o inicio del período). */
  timeline: Map<ISODate, number>;
};

/** Recorre los pasos en orden y calcula racha actual y récord. */
export function runStreak(
  steps: { key: ISODate; step: Step }[],
  mode: StreakMode,
): Omit<StreakResult, "unit"> {
  let run = 0;
  let best = 0;
  let lastWasMiss = false;
  const timeline = new Map<ISODate, number>();

  for (const { key, step } of steps) {
    if (step === "hit") {
      run++;
      lastWasMiss = false;
      best = Math.max(best, run);
    } else if (step === "miss") {
      if (mode === "strict" || lastWasMiss) run = 0;
      lastWasMiss = true;
    }
    timeline.set(key, run);
  }
  return { current: run, best, timeline };
}

function dailySteps(habit: StatsHabit, index: LogIndex, pauses: PauseLite[], today: ISODate) {
  if (habit.start > today) return [];
  return eachDay(habit.start, today).map((date) => {
    const e = evaluateDay(habit, date, getLog(index, habit.id, date), pauses, today);
    const step: Step =
      habit.kind === "negative"
        ? e === "clean"
          ? "hit"
          : e === "occurred"
            ? "miss"
            : "neutral"
        : isHit(e)
          ? "hit"
          : e === "missed"
            ? "miss"
            : "neutral";
    return { key: date, step };
  });
}

function periodSteps(habit: StatsHabit, index: LogIndex, pauses: PauseLite[], today: ISODate) {
  const steps: { key: ISODate; step: Step }[] = [];
  if (habit.start > today) return steps;
  const target = habit.target_value ?? 1;
  const currentKey = periodKey(habit.target_period, today);

  for (
    let key = periodKey(habit.target_period, habit.start);
    key <= currentKey;
    key = nextPeriod(habit.target_period, key)
  ) {
    const met = periodActual(habit, index, key, today) >= target;
    if (met) {
      steps.push({ key, step: "hit" });
      continue;
    }
    const end = periodEnd(habit.target_period, key);
    const inProgress = key === currentKey;
    const partialStart = habit.start > key; // el hábito arrancó a mitad de período
    const hadPause = eachDay(key, end).some((d) => isPausedOn(habit.id, d, pauses));
    steps.push({ key, step: inProgress || partialStart || hadPause ? "neutral" : "miss" });
  }
  return steps;
}

export function habitStreak(
  habit: StatsHabit,
  index: LogIndex,
  pauses: PauseLite[],
  today: ISODate,
): StreakResult {
  if (habit.kind === "positive" && habit.target_period !== "daily") {
    const r = runStreak(periodSteps(habit, index, pauses, today), habit.streak_mode);
    return { ...r, unit: habit.target_period === "weekly" ? "semanas" : "meses" };
  }
  // Los negativos siempre son estrictos: si pasó, se reinicia.
  const mode = habit.kind === "negative" ? "strict" : habit.streak_mode;
  return { ...runStreak(dailySteps(habit, index, pauses, today), mode), unit: "días" };
}

/** Racha vigente en una fecha (para multiplicar XP). */
export function streakAt(result: StreakResult, habit: StatsHabit, date: ISODate): number {
  const key = periodKey(habit.kind === "positive" ? habit.target_period : "daily", date);
  return result.timeline.get(key) ?? 0;
}
