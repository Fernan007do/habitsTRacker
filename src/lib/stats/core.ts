/**
 * Base de las estadísticas: cómo se evalúa cada hábito en cada día.
 * Todo puro: recibe hábitos, registros y pausas, y devuelve datos.
 */
import { addDays, eachDay, startOfMonth, startOfWeek, type ISODate } from "../dates";
import { isCompleted, isDueOn, isPausedOn, isScheduledOn, type HabitLite, type LogLite, type PauseLite } from "../habits";
import type { Habit } from "../supabase/types";

export type StatsHabit = HabitLite &
  Pick<Habit, "name" | "streak_mode" | "sort_order" | "category_id"> & {
    /** Primer día que cuenta: creación del hábito o primer registro, lo que sea antes. */
    start: ISODate;
  };

/** Registros indexados: hábito → fecha → registro. */
export type LogIndex = Map<string, Map<ISODate, LogLite>>;

export function indexLogs(logs: LogLite[]): LogIndex {
  const index: LogIndex = new Map();
  for (const l of logs) {
    let byDate = index.get(l.habit_id);
    if (!byDate) index.set(l.habit_id, (byDate = new Map()));
    byDate.set(l.date, l);
  }
  return index;
}

export function getLog(index: LogIndex, habitId: string, date: ISODate): LogLite | undefined {
  return index.get(habitId)?.get(date);
}

/**
 * Resultado de un hábito en un día:
 * - done/minimum: cumplido
 * - missed: tocaba y no se hizo (solo días ya pasados)
 * - pending: hoy, todavía sin hacer
 * - neutral: no cuenta (pausa, no tocaba, salteado, o meta semanal sin hacer ese día)
 * - occurred/clean: para hábitos a evitar
 * - out: antes de que existiera el hábito o en el futuro
 */
export type DayEval =
  | "done"
  | "minimum"
  | "missed"
  | "pending"
  | "neutral"
  | "occurred"
  | "clean"
  | "out";

export function evaluateDay(
  habit: StatsHabit,
  date: ISODate,
  log: LogLite | undefined,
  pauses: PauseLite[],
  today: ISODate,
): DayEval {
  if (date < habit.start || date > today) return "out";
  if (isPausedOn(habit.id, date, pauses)) return "neutral";

  if (habit.kind === "negative") {
    if (log?.status === "occurred") return "occurred";
    // Los automáticos (pantallas) solo cuentan los días con datos cargados.
    if (habit.auto_source && !log) return "neutral";
    return "clean";
  }

  if (log && isCompleted(log.status)) return log.status as "done" | "minimum";
  if (log?.status === "skipped") return "neutral";
  if (!isScheduledOn(habit, date)) return "neutral";
  if (habit.target_period !== "daily") return "neutral";
  return date === today ? "pending" : "missed";
}

export const isHit = (e: DayEval) => e === "done" || e === "minimum";

/** Inicio del período (semana o mes) de una fecha. */
export function periodKey(period: Habit["target_period"], date: ISODate): ISODate {
  if (period === "weekly") return startOfWeek(date);
  if (period === "monthly") return startOfMonth(date);
  return date;
}

export function nextPeriod(period: Habit["target_period"], key: ISODate): ISODate {
  if (period === "weekly") return addDays(key, 7);
  if (period === "monthly") return startOfMonth(addDays(key, 31));
  return addDays(key, 1);
}

export function periodEnd(period: Habit["target_period"], key: ISODate): ISODate {
  return addDays(nextPeriod(period, key), -1);
}

/**
 * Avance de un período cerrado o en curso, contando solo días desde `habit.start`
 * hasta `today`. Sí/no: días cumplidos. Cantidad: suma de valores.
 */
export function periodActual(
  habit: StatsHabit,
  index: LogIndex,
  key: ISODate,
  today: ISODate,
): number {
  const from = key < habit.start ? habit.start : key;
  const end = periodEnd(habit.target_period, key);
  const to = end > today ? today : end;
  if (from > to) return 0;
  let total = 0;
  for (const d of eachDay(from, to)) {
    const log = getLog(index, habit.id, d);
    if (!log) continue;
    if (habit.measure === "quantity") total += Number(log.value) || 0;
    else if (isCompleted(log.status)) total += 1;
  }
  return Math.round(total * 100) / 100;
}

/**
 * Puntaje de un día para el mapa de calor y el contador:
 * cuentan los obligatorios de ese día y los flexibles que se hicieron.
 * Misma regla que la pantalla Hoy.
 */
export function dayScore(
  habits: StatsHabit[],
  index: LogIndex,
  pauses: PauseLite[],
  date: ISODate,
  today: ISODate,
): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const h of habits) {
    if (h.kind !== "positive" || h.auto_source) continue;
    const e = evaluateDay(h, date, getLog(index, h.id, date), pauses, today);
    if (e === "out" || isPausedOn(h.id, date, pauses)) continue;
    if (isHit(e)) {
      done++;
      total++;
    } else if (isDueOn(h, date) && getLog(index, h.id, date)?.status !== "skipped") {
      // Obligatorio ese día (diario o semanal con día fijo) y no se hizo.
      total++;
    }
  }
  return { done, total };
}
