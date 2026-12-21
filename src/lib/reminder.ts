/**
 * Recordatorio de las 21:00 (funciones puras): qué te falta de hoy.
 * Usa exactamente la misma regla que el contador de la pantalla Hoy.
 */
import type { ISODate } from "./dates";
import {
  compareChronological,
  todayState,
  type HabitLite,
  type LogLite,
  type PauseLite,
} from "./habits";
import type { Habit } from "./supabase/types";

type ReminderHabit = HabitLite & Pick<Habit, "name" | "sort_order">;

export function pendingToday(
  habits: ReminderHabit[],
  logs: LogLite[],
  pauses: PauseLite[],
  plannedIds: Set<string>,
  today: ISODate,
): ReminderHabit[] {
  const byHabit = new Map(
    logs.filter((l) => l.date === today).map((l) => [l.habit_id, l]),
  );
  return habits
    .map((h) =>
      plannedIds.has(h.id) && h.kind === "positive"
        ? { ...h, plannedDates: new Set([today]) }
        : h,
    )
    .filter((h) => {
      const s = todayState(h, byHabit.get(h.id), today, pauses);
      return s.countsToday && !s.doneToday && s.status !== "skipped";
    })
    .sort(compareChronological);
}

/** Lista en castellano: "A", "A y B", "A, B y 2 más". */
function listNames(names: string[], max = 2): string {
  if (names.length <= max + 1) {
    return names.length <= 1
      ? (names[0] ?? "")
      : `${names.slice(0, -1).join(", ")} y ${names.at(-1)}`;
  }
  return `${names.slice(0, max).join(", ")} y ${names.length - max} más`;
}

/** null = no hay nada que recordar (no se manda notificación). */
export function reminderMessage(
  pending: string[],
  checkinDone: boolean,
): { title: string; body: string } | null {
  if (!pending.length && checkinDone) return null;
  if (!pending.length) {
    return {
      title: "¡Día completo! 🎉",
      body: "Solo te falta el check-in: energía, ánimo y horas de sueño.",
    };
  }
  const n = pending.length;
  const body = `${listNames(pending)}.${checkinDone ? "" : " Y el check-in del día."}`;
  return {
    title:
      n === 1 ? "Te falta 1 hábito de hoy" : `Te faltan ${n} hábitos de hoy`,
    body,
  };
}
