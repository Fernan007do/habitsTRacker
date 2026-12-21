/** Arma, en el servidor, todos los datos del dashboard a partir del historial. */
import { addDays, type ISODate } from "../dates";
import type { PauseLite } from "../habits";
import type { Category, DailyCheckin } from "../supabase/types";
import { dayScore, evaluateDay, getLog, isHit, type LogIndex, type StatsHabit } from "./core";
import { monthOverMonth, type MonthComparison } from "./compare";
import {
  checkinSeries,
  heatmapWeeks,
  monthlyTotals,
  weekGoals,
  type CheckinPoint,
  type HeatCell,
  type WeekGoal,
} from "./series";
import { habitStreak, type StreakResult } from "./streaks";
import { computeXp, levelFor, type LevelInfo } from "./xp";

export type HabitSummary = {
  id: string;
  name: string;
  color: string;
  categoryName: string;
  kind: "positive" | "negative";
  streak: { current: number; best: number; unit: StreakResult["unit"] };
  month: MonthComparison;
};

export type DayDetail = { done: number[]; missed: number[]; occurred: number[] };

export type DashboardData = {
  today: ISODate;
  level: LevelInfo;
  todayScore: { done: number; total: number };
  bestActive: HabitSummary | null;
  longestClean: HabitSummary | null;
  habits: HabitSummary[];
  heatmap: HeatCell[][];
  /** Detalle por día para el mapa de calor (índices en `habits`). */
  dayDetails: Record<ISODate, DayDetail>;
  weekGoals: (WeekGoal & { color: string })[];
  quantityHabits: { id: string; name: string; unit: string | null; color: string; totals: { month: ISODate; label: string; value: number }[] }[];
  checkins: CheckinPoint[];
};

export function buildDashboard(input: {
  today: ISODate;
  habits: StatsHabit[];
  categories: Category[];
  index: LogIndex;
  pauses: PauseLite[];
  checkins: Pick<DailyCheckin, "date" | "energy" | "mood" | "sleep_hours">[];
}): DashboardData {
  const { today, habits, categories, index, pauses, checkins } = input;
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  // Los positivos automáticos no se tildan; los negativos automáticos (pantallas) sí cuentan.
  const tracked = habits.filter((h) => !(h.auto_source && h.kind === "positive"));

  const streaks = new Map(tracked.map((h) => [h.id, habitStreak(h, index, pauses, today)]));

  const summaries: HabitSummary[] = tracked.map((h) => {
    const c = categoryById.get(h.category_id);
    const s = streaks.get(h.id)!;
    return {
      id: h.id,
      name: h.name,
      color: c?.color ?? "#888",
      categoryName: c?.name ?? "",
      kind: h.kind,
      streak: { current: s.current, best: s.best, unit: s.unit },
      month: monthOverMonth(h, index, pauses, today),
    };
  });

  // Mejor racha activa: se priorizan las de días (son comparables entre sí).
  const positives = summaries.filter((s) => s.kind === "positive" && s.streak.current > 0);
  const byDays = positives.filter((s) => s.streak.unit === "días");
  const pool = byDays.length ? byDays : positives;
  const bestActive = pool.reduce<HabitSummary | null>(
    (best, s) => (!best || s.streak.current > best.streak.current ? s : best),
    null,
  );
  const longestClean = summaries
    .filter((s) => s.kind === "negative")
    .reduce<HabitSummary | null>((best, s) => (!best || s.streak.current > best.streak.current ? s : best), null);

  const heatmap = heatmapWeeks(habits, index, pauses, today);
  const position = new Map(summaries.map((s, i) => [s.id, i]));
  const dayDetails: Record<ISODate, DayDetail> = {};
  for (const cell of heatmap.flat()) {
    if (cell.future) continue;
    const detail: DayDetail = { done: [], missed: [], occurred: [] };
    for (const h of tracked) {
      const e = evaluateDay(h, cell.date, getLog(index, h.id, cell.date), pauses, today);
      const i = position.get(h.id)!;
      if (isHit(e)) detail.done.push(i);
      else if (e === "missed") detail.missed.push(i);
      else if (e === "occurred") detail.occurred.push(i);
    }
    if (detail.done.length || detail.missed.length || detail.occurred.length) {
      dayDetails[cell.date] = detail;
    }
  }

  return {
    today,
    level: levelFor(computeXp(habits, index, pauses, streaks, today)),
    todayScore: dayScore(habits, index, pauses, today, today),
    bestActive,
    longestClean,
    habits: summaries,
    heatmap,
    dayDetails,
    weekGoals: weekGoals(habits, index, pauses, today).map((g) => ({
      ...g,
      color: categoryById.get(g.categoryId)?.color ?? "#888",
    })),
    quantityHabits: tracked
      .filter((h) => h.kind === "positive" && h.measure === "quantity")
      .map((h) => ({
        id: h.id,
        name: h.name,
        unit: h.unit,
        color: categoryById.get(h.category_id)?.color ?? "#888",
        totals: monthlyTotals(h, index, today, 12),
      })),
    checkins: checkinSeries(habits, index, pauses, checkins, today, 30),
  };
}

/** Desde qué fecha pedir check-ins para el gráfico. */
export const checkinsFrom = (today: ISODate) => addDays(today, -29);
