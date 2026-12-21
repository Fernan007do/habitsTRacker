/**
 * Lógica pura de hábitos para la pantalla Hoy. Sin React ni Supabase:
 * todo entra por parámetro, así se puede testear.
 */
import { startOfMonth, startOfWeek, weekdayOf, type ISODate } from "./dates";
import type { Habit, HabitLog, LogStatus, Pause } from "./supabase/types";

export type HabitLite = Pick<
  Habit,
  | "id"
  | "kind"
  | "measure"
  | "unit"
  | "target_value"
  | "target_period"
  | "scheduled_weekdays"
  | "minimum_value"
  | "daily_target"
  | "auto_source"
  | "time_of_day"
> & {
  /** Días en que el calendario lo planificó (fase 5). Planificado = obligatorio ese día, no hecho. */
  plannedDates?: ReadonlySet<ISODate>;
};
export type LogLite = Pick<HabitLog, "habit_id" | "date" | "status" | "value">;
export type PauseLite = Pick<Pause, "habit_id" | "start_date" | "end_date">;

export function isCompleted(status: LogStatus | null | undefined): boolean {
  return status === "done" || status === "minimum";
}

export function isScheduledOn(habit: Pick<Habit, "scheduled_weekdays">, date: ISODate): boolean {
  const days = habit.scheduled_weekdays;
  if (!days || days.length === 0) return true;
  return days.includes(weekdayOf(date));
}

export function isPausedOn(habitId: string, date: ISODate, pauses: PauseLite[]): boolean {
  return pauses.some(
    (p) =>
      (p.habit_id === null || p.habit_id === habitId) &&
      p.start_date <= date &&
      date <= p.end_date,
  );
}

/**
 * Estado de un hábito de cantidad según el valor cargado ese día.
 * - Meta diaria: llega a la meta → done; llega al mínimo → minimum; si no → missed.
 * - Meta semanal/mensual: cualquier valor > 0 cuenta como hecho ese día.
 * - 0 o nada → null (no hay registro).
 */
export function quantityStatus(habit: HabitLite, value: number): LogStatus | null {
  if (!(value > 0)) return null;
  if (habit.target_period !== "daily") return "done";
  const target = habit.target_value ?? 0;
  if (value >= target) return "done";
  if (habit.minimum_value != null && value >= habit.minimum_value) return "minimum";
  return "missed";
}

/**
 * Hábito con meta por sesión: sí/no semanal o mensual con `daily_target`
 * (por ejemplo, Estudio personal: 1 por semana, 40 min cada vez).
 */
export function isSessionHabit(
  habit: Pick<HabitLite, "kind" | "measure" | "target_period" | "daily_target">,
): boolean {
  return (
    habit.kind === "positive" &&
    habit.measure === "boolean" &&
    habit.target_period !== "daily" &&
    (habit.daily_target ?? 0) > 0
  );
}

/**
 * Estado de una sesión según los minutos cargados: llega a la meta → done;
 * al mínimo → minimum; menos → partial (queda anotado, no suma); 0 → null.
 */
export function sessionStatus(habit: HabitLite, minutes: number): LogStatus | null {
  if (!(minutes > 0)) return null;
  if (minutes >= (habit.daily_target ?? Infinity)) return "done";
  if (habit.minimum_value != null && minutes >= habit.minimum_value) return "minimum";
  return "partial";
}

/** Estado de cualquier hábito que se carga con un valor (cantidad o sesión). */
export function valueStatus(habit: HabitLite, value: number): LogStatus | null {
  return isSessionHabit(habit) ? sessionStatus(habit, value) : quantityStatus(habit, value);
}

/** Unidad en que se carga el valor: las sesiones van siempre en minutos. */
export function valueUnit(habit: HabitLite): string | null {
  return isSessionHabit(habit) ? "min" : habit.unit;
}

export type QuickAdd = { label: string; amount: number };

/** Botones rápidos expresados en la unidad del hábito. */
export function quickAddOptions(unit: string | null): QuickAdd[] {
  switch (unit) {
    case "h":
      return [
        { label: "+15 min", amount: 0.25 },
        { label: "+30 min", amount: 0.5 },
        { label: "+1 h", amount: 1 },
      ];
    case "min":
      return [
        { label: "+15 min", amount: 15 },
        { label: "+30 min", amount: 30 },
        { label: "+1 h", amount: 60 },
      ];
    default:
      return [
        { label: "+1", amount: 1 },
        { label: "+5", amount: 5 },
      ];
  }
}

/** Redondea para evitar 0.30000000000000004 al sumar cuartos de hora. */
export function roundValue(n: number): number {
  return Math.round(n * 100) / 100;
}

/** "1 h 30 min", "45 min", "3 veces" */
export function formatValue(value: number, unit: string | null): string {
  const v = roundValue(value);
  if (unit === "h") {
    const totalMin = Math.round(v * 60);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h === 0) return `${m} min`;
    return m === 0 ? `${h} h` : `${h} h ${m} min`;
  }
  if (unit === "min") return `${v} min`;
  return unit ? `${v} ${unit}` : `${v}`;
}

export function periodStart(period: Habit["target_period"], today: ISODate): ISODate {
  if (period === "weekly") return startOfWeek(today);
  if (period === "monthly") return startOfMonth(today);
  return today;
}

/**
 * Avance del período (semana o mes) que contiene `today`.
 * Sí/no: días cumplidos. Cantidad: suma de valores.
 */
export function periodProgress(
  habit: HabitLite,
  logs: LogLite[],
  today: ISODate,
): { current: number; target: number } {
  const from = periodStart(habit.target_period, today);
  const inPeriod = logs.filter(
    (l) => l.habit_id === habit.id && l.date >= from && l.date <= today,
  );
  const current =
    habit.measure === "quantity"
      ? roundValue(inPeriod.reduce((sum, l) => sum + (Number(l.value) || 0), 0))
      : inPeriod.filter((l) => isCompleted(l.status)).length;
  return { current, target: habit.target_value ?? 1 };
}

/** El calendario lo planificó para ese día (los hábitos a evitar nunca se planifican). */
export function isPlannedOn(habit: Pick<HabitLite, "kind" | "plannedDates">, date: ISODate): boolean {
  return habit.kind === "positive" && (habit.plannedDates?.has(date) ?? false);
}

/**
 * "Obligatorio hoy": diario, con días fijos que incluyen hoy, o planificado
 * en el calendario. Los semanales/mensuales sin días fijos son flexibles.
 */
export function isDueOn(habit: HabitLite, date: ISODate): boolean {
  if (isPlannedOn(habit, date)) return true;
  if (!isScheduledOn(habit, date)) return false;
  return habit.target_period === "daily" || (habit.scheduled_weekdays?.length ?? 0) > 0;
}

/** Orden del día: por hora sugerida (sin hora al final) y después por orden manual. */
export function compareChronological(
  a: Pick<Habit, "time_of_day" | "sort_order">,
  b: Pick<Habit, "time_of_day" | "sort_order">,
): number {
  if (a.time_of_day && b.time_of_day && a.time_of_day !== b.time_of_day) {
    return a.time_of_day < b.time_of_day ? -1 : 1;
  }
  if (a.time_of_day && !b.time_of_day) return -1;
  if (!a.time_of_day && b.time_of_day) return 1;
  return a.sort_order - b.sort_order;
}

/** "07:30:00" → "07:30" */
export function formatTime(time: string | null): string | null {
  return time ? time.slice(0, 5) : null;
}

export type TodayState = {
  habitId: string;
  scheduled: boolean;
  /** Obligatorio hoy (ver isDueOn). */
  due: boolean;
  paused: boolean;
  status: LogStatus | null;
  value: number;
  /** Cuenta en el contador "x/y" del día. */
  countsToday: boolean;
  doneToday: boolean;
};

export function todayState(
  habit: HabitLite,
  todayLog: LogLite | undefined,
  today: ISODate,
  pauses: PauseLite[],
): TodayState {
  const scheduled = isScheduledOn(habit, today) || isPlannedOn(habit, today);
  const due = isDueOn(habit, today);
  const paused = isPausedOn(habit.id, today, pauses);
  const status = todayLog?.status ?? null;
  const value = Number(todayLog?.value) || 0;
  const doneToday = isCompleted(status);

  // Los obligatorios de hoy siempre cuentan; los flexibles solo si los hiciste hoy,
  // así un día sin entrenamiento no te baja el porcentaje.
  const eligible =
    habit.kind === "positive" && !habit.auto_source && scheduled && !paused;
  const countsToday = eligible && (due || doneToday);

  return { habitId: habit.id, scheduled, due, paused, status, value, countsToday, doneToday };
}

export function dayProgress(states: TodayState[]): { done: number; total: number } {
  const counted = states.filter((s) => s.countsToday);
  return { done: counted.filter((s) => s.doneToday).length, total: counted.length };
}
