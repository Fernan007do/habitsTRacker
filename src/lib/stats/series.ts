/** Series para el dashboard: mapa de calor, metas de la semana, horas por mes, check-ins. */
import {
  addDays,
  eachDay,
  shortDayLabel,
  shortMonthLabel,
  startOfMonth,
  startOfWeek,
  type ISODate,
} from "../dates";
import { isScheduledOn, type PauseLite } from "../habits";
import type { DailyCheckin } from "../supabase/types";
import { dayScore, getLog, isHit, evaluateDay, periodActual, type LogIndex, type StatsHabit } from "./core";

export type HeatCell = { date: ISODate; done: number; total: number; ratio: number | null; future: boolean };

/**
 * Grilla del mapa de calor: semanas (columnas, de lunes a domingo) desde hace
 * `weeks` semanas hasta la semana actual.
 */
export function heatmapWeeks(
  habits: StatsHabit[],
  index: LogIndex,
  pauses: PauseLite[],
  today: ISODate,
  weeks = 53,
): HeatCell[][] {
  const first = addDays(startOfWeek(today), -7 * (weeks - 1));
  const columns: HeatCell[][] = [];
  for (let w = 0; w < weeks; w++) {
    const monday = addDays(first, w * 7);
    columns.push(
      eachDay(monday, addDays(monday, 6)).map((date) => {
        if (date > today) return { date, done: 0, total: 0, ratio: null, future: true };
        const { done, total } = dayScore(habits, index, pauses, date, today);
        return { date, done, total, ratio: total ? done / total : null, future: false };
      }),
    );
  }
  return columns;
}

/** Nivel de intensidad 0–4 para pintar una celda. */
export function heatLevel(ratio: number | null): 0 | 1 | 2 | 3 | 4 {
  if (ratio === null || ratio === 0) return 0;
  if (ratio < 0.4) return 1;
  if (ratio < 0.7) return 2;
  if (ratio < 1) return 3;
  return 4;
}

export type WeekGoal = {
  habitId: string;
  name: string;
  categoryId: string;
  current: number;
  target: number;
  unit: string | null;
};

/**
 * Metas de la semana en curso. Semanales: su meta. Diarios: días que tocan
 * en la semana (por ejemplo guitarra 7/7). Los mensuales no van acá.
 */
export function weekGoals(
  habits: StatsHabit[],
  index: LogIndex,
  pauses: PauseLite[],
  today: ISODate,
): WeekGoal[] {
  const monday = startOfWeek(today);
  const week = eachDay(monday, addDays(monday, 6));
  return habits
    .filter((h) => h.kind === "positive" && !h.auto_source && h.target_period !== "monthly")
    .map((h) => {
      if (h.target_period === "weekly") {
        return {
          habitId: h.id,
          name: h.name,
          categoryId: h.category_id,
          current: periodActual(h, index, monday, today),
          target: h.target_value ?? 1,
          unit: h.measure === "quantity" ? h.unit : null,
        };
      }
      const target = week.filter((d) => isScheduledOn(h, d)).length;
      const current = week.filter(
        (d) => d <= today && isHit(evaluateDay(h, d, getLog(index, h.id, d), pauses, today)),
      ).length;
      return { habitId: h.id, name: h.name, categoryId: h.category_id, current, target, unit: null };
    });
}

/** Suma por mes de un hábito de cantidad, los últimos `months` meses (incluye el actual). */
export function monthlyTotals(
  habit: StatsHabit,
  index: LogIndex,
  today: ISODate,
  months = 12,
): { month: ISODate; label: string; value: number }[] {
  const out: { month: ISODate; label: string; value: number }[] = [];
  let m = startOfMonth(today);
  for (let i = 0; i < months; i++) {
    out.unshift({ month: m, label: shortMonthLabel(m), value: 0 });
    m = startOfMonth(addDays(m, -1));
  }
  const byMonth = new Map(out.map((o) => [o.month, o]));
  for (const [date, log] of index.get(habit.id) ?? []) {
    const row = byMonth.get(startOfMonth(date));
    if (row && date <= today) row.value += Number(log.value) || 0;
  }
  for (const o of out) o.value = Math.round(o.value * 100) / 100;
  return out;
}

export type CheckinPoint = {
  date: ISODate;
  label: string;
  energy: number | null;
  mood: number | null;
  sleep: number | null;
  /** % cumplido del día (0–100) o null si no había nada que contar. */
  pct: number | null;
};

export function checkinSeries(
  habits: StatsHabit[],
  index: LogIndex,
  pauses: PauseLite[],
  checkins: Pick<DailyCheckin, "date" | "energy" | "mood" | "sleep_hours">[],
  today: ISODate,
  days = 30,
): CheckinPoint[] {
  const byDate = new Map(checkins.map((c) => [c.date, c]));
  return eachDay(addDays(today, -(days - 1)), today).map((date) => {
    const c = byDate.get(date);
    const { done, total } = dayScore(habits, index, pauses, date, today);
    return {
      date,
      label: shortDayLabel(date),
      energy: c?.energy ?? null,
      mood: c?.mood ?? null,
      sleep: c?.sleep_hours != null ? Number(c.sleep_hours) : null,
      pct: total ? Math.round((done / total) * 100) : null,
    };
  });
}
