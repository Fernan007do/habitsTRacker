/**
 * XP y niveles (versión base; la fase 4 suma logros e insights).
 * - 10 XP por hábito cumplido; la versión mínima vale la mitad.
 * - Bonus por racha: ×1.5 desde 7 seguidos, ×2 desde 30.
 * - +100 XP por cada semana cerrada al 100% (todos los días completos y
 *   todas las metas semanales cumplidas).
 */
import { addDays, eachDay, startOfWeek, type ISODate } from "../dates";
import { isPausedOn, type PauseLite } from "../habits";
import { dayScore, evaluateDay, periodActual, type LogIndex, type StatsHabit } from "./core";
import { streakAt, type StreakResult } from "./streaks";

export const XP_PER_HABIT = 10;
export const PERFECT_WEEK_BONUS = 100;

export function streakMultiplier(streak: number): number {
  if (streak >= 30) return 2;
  if (streak >= 7) return 1.5;
  return 1;
}

export const LEVELS = [
  { min: 0, name: "Semilla" },
  { min: 300, name: "Brote" },
  { min: 800, name: "Plantita" },
  { min: 1600, name: "Arbusto" },
  { min: 2800, name: "Árbol joven" },
  { min: 4500, name: "Árbol firme" },
  { min: 7000, name: "Roble" },
  { min: 10000, name: "Bosque" },
  { min: 14000, name: "Montaña" },
  { min: 19000, name: "Cumbre" },
  { min: 25000, name: "Faro" },
  { min: 32000, name: "Constelación" },
  { min: 40000, name: "Leyenda" },
] as const;

export type LevelInfo = {
  level: number;
  name: string;
  xp: number;
  levelMin: number;
  nextMin: number | null;
  /** 0 a 1 hacia el próximo nivel (1 si es el último). */
  progress: number;
};

export function levelFor(xp: number): LevelInfo {
  let i = 0;
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].min) i++;
  const levelMin = LEVELS[i].min;
  const nextMin = i + 1 < LEVELS.length ? LEVELS[i + 1].min : null;
  return {
    level: i + 1,
    name: LEVELS[i].name,
    xp,
    levelMin,
    nextMin,
    progress: nextMin === null ? 1 : (xp - levelMin) / (nextMin - levelMin),
  };
}

export function computeXp(
  habits: StatsHabit[],
  index: LogIndex,
  pauses: PauseLite[],
  streaks: Map<string, StreakResult>,
  today: ISODate,
): number {
  let xp = 0;

  for (const h of habits) {
    if (h.kind !== "positive" || h.auto_source || h.start > today) continue;
    const streak = streaks.get(h.id);
    for (const [date, log] of index.get(h.id) ?? []) {
      if (date < h.start || date > today) continue;
      const e = evaluateDay(h, date, log, pauses, today);
      if (e !== "done" && e !== "minimum") continue;
      const base = e === "minimum" ? XP_PER_HABIT / 2 : XP_PER_HABIT;
      const run = streak ? streakAt(streak, h, date) : 0;
      xp += base * streakMultiplier(run);
    }
  }

  return Math.round(xp + perfectWeeks(habits, index, pauses, today) * PERFECT_WEEK_BONUS);
}

/** Semanas ya cerradas (lunes a domingo, antes de la actual) completas al 100%. */
export function perfectWeeks(
  habits: StatsHabit[],
  index: LogIndex,
  pauses: PauseLite[],
  today: ISODate,
): number {
  const tracked = habits.filter((h) => h.kind === "positive" && !h.auto_source);
  if (tracked.length === 0) return 0;
  const earliest = tracked.reduce((min, h) => (h.start < min ? h.start : min), tracked[0].start);
  const currentWeek = startOfWeek(today);
  let count = 0;

  for (let monday = startOfWeek(earliest); monday < currentWeek; monday = addDays(monday, 7)) {
    const days = eachDay(monday, addDays(monday, 6));
    let counted = 0;
    const allDaysComplete = days.every((d) => {
      const { done, total } = dayScore(habits, index, pauses, d, today);
      counted += total;
      return done === total;
    });
    if (!allDaysComplete || counted === 0) continue;

    const weeklyMet = tracked
      .filter((h) => h.target_period === "weekly" && h.start <= monday)
      .every((h) => {
        const paused = days.some((d) => isPausedOn(h.id, d, pauses));
        return paused || periodActual(h, index, monday, today) >= (h.target_value ?? 1);
      });
    if (weeklyMet) count++;
  }
  return count;
}
