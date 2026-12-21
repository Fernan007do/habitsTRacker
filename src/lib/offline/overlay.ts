/**
 * Mostrar lo que cargaste sin conexión sobre los datos guardados.
 * Funciones puras: reciben los datos cargados y los cambios (en orden)
 * y devuelven cómo se ven con esos cambios aplicados.
 */
import type { LogLite } from "../habits";
import type { Op } from "./ops";

type Values = { energy: number | null; mood: number | null; sleep_hours: number | null; note: string | null };

export function overlayLogs(logs: LogLite[], ops: Op[]): LogLite[] {
  const map = new Map(logs.map((l) => [`${l.habit_id}:${l.date}`, l]));
  for (const op of ops) {
    if (op.kind === "habit_log.set") {
      map.set(`${op.habitId}:${op.date}`, { habit_id: op.habitId, date: op.date, status: op.status, value: op.value });
    } else if (op.kind === "habit_log.delete") {
      map.delete(`${op.habitId}:${op.date}`);
    }
  }
  return [...map.values()];
}

export function overlayCheckin(checkin: Values | null, date: string, ops: Op[]): Values | null {
  let out = checkin;
  for (const op of ops) {
    if (op.kind === "checkin.set" && op.date === date) {
      out = { energy: op.energy, mood: op.mood, sleep_hours: op.sleepHours, note: op.note };
    }
  }
  return out;
}

type ScreenEntry = { date: string; platform_id: string; minutes: number };

export function overlayScreen<T extends ScreenEntry>(entries: T[], ops: Op[]): ScreenEntry[] {
  const map = new Map<string, ScreenEntry>(entries.map((e) => [`${e.date}:${e.platform_id}`, e]));
  for (const op of ops) {
    if (op.kind === "screen_time.set") {
      map.set(`${op.date}:${op.platformId}`, { date: op.date, platform_id: op.platformId, minutes: op.minutes });
    }
  }
  return [...map.values()];
}

type Progress = { id: string; project_id: string; date: string; units_done: number; note: string | null };

export function overlayProgress<T extends Progress>(rows: T[], ops: Op[]): Progress[] {
  let out: Progress[] = [...rows];
  for (const op of ops) {
    if (op.kind === "project_progress.add" && !out.some((r) => r.id === op.rowId)) {
      out = [{ id: op.rowId, project_id: op.projectId, date: op.date, units_done: op.units, note: op.note }, ...out];
    } else if (op.kind === "project_progress.delete") {
      out = out.filter((r) => r.id !== op.rowId);
    }
  }
  return out;
}

export function overlayProjects<T extends { id: string; status: string; completed_at?: string | null }>(
  projects: T[],
  ops: Op[],
): T[] {
  return projects.map((p) => {
    let out = p;
    for (const op of ops) if (op.kind === "project.update" && op.projectId === p.id) out = { ...out, ...op.patch };
    return out;
  });
}
