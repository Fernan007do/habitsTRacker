/** Porcentaje de cumplimiento y comparación "este mes contra el mes pasado". */
import { addDays, daysInMonth, eachDay, endOfMonth, startOfMonth, startOfPrevMonth, type ISODate } from "../dates";
import { isPausedOn, type PauseLite } from "../habits";
import { evaluateDay, getLog, isHit, type LogIndex, type StatsHabit } from "./core";

/**
 * Cumplimiento de un hábito entre `from` y `to` (0 a 1), o null si no hay días que cuenten.
 * - Diarios: días cumplidos / días que tocaban (hoy sin hacer no cuenta todavía).
 * - Semanales/mensuales: lo hecho contra la meta proporcional a los días del rango.
 * - A evitar: días limpio / días.
 */
export function completionRate(
  habit: StatsHabit,
  index: LogIndex,
  pauses: PauseLite[],
  from: ISODate,
  to: ISODate,
  today: ISODate,
): number | null {
  const start = from < habit.start ? habit.start : from;
  const end = to > today ? today : to;
  if (start > end) return null;

  let hits = 0;
  let misses = 0;
  let eligibleDays = 0;
  let amount = 0;

  for (const date of eachDay(start, end)) {
    const log = getLog(index, habit.id, date);
    const e = evaluateDay(habit, date, log, pauses, today);
    if (e === "out") continue;

    if (habit.kind === "negative") {
      if (e === "clean") hits++;
      else if (e === "occurred") misses++;
      continue;
    }

    if (habit.target_period === "daily") {
      if (isHit(e)) hits++;
      else if (e === "missed") misses++;
      continue;
    }

    // Metas por período: los días en pausa no suman a lo esperado.
    if (isPausedOn(habit.id, date, pauses)) continue;
    eligibleDays++;
    if (habit.measure === "quantity") amount += Number(log?.value) || 0;
    else if (isHit(e)) amount += 1;
  }

  if (habit.kind === "negative" || habit.target_period === "daily") {
    const total = hits + misses;
    return total === 0 ? null : hits / total;
  }

  const periodDays = habit.target_period === "weekly" ? 7 : daysInMonth(start);
  const expected = ((habit.target_value ?? 1) * eligibleDays) / periodDays;
  if (expected <= 0) return null;
  return Math.min(1, amount / expected);
}

/**
 * Rangos comparables: del 1 a hoy en este mes, y del 1 al mismo día el mes pasado
 * (si el mes pasado es más corto, hasta su último día).
 */
export function monthRanges(today: ISODate) {
  const day = Number(today.slice(8, 10));
  const lastStart = startOfPrevMonth(today);
  const lastEndCandidate = addDays(lastStart, day - 1);
  const lastMonthEnd = endOfMonth(lastStart);
  return {
    current: { from: startOfMonth(today), to: today },
    previous: {
      from: lastStart,
      to: lastEndCandidate > lastMonthEnd ? lastMonthEnd : lastEndCandidate,
    },
  };
}

export type MonthComparison = {
  current: number | null;
  previous: number | null;
  /** Diferencia en puntos porcentuales, o null si falta alguno de los dos. */
  deltaPoints: number | null;
};

export function monthOverMonth(
  habit: StatsHabit,
  index: LogIndex,
  pauses: PauseLite[],
  today: ISODate,
): MonthComparison {
  const { current, previous } = monthRanges(today);
  const c = completionRate(habit, index, pauses, current.from, current.to, today);
  const p = completionRate(habit, index, pauses, previous.from, previous.to, today);
  return {
    current: c,
    previous: p,
    deltaPoints: c === null || p === null ? null : Math.round((c - p) * 100),
  };
}
