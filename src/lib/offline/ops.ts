/**
 * Cambios que se pueden guardar sin conexión. Cada uno es idempotente:
 * mandarlo dos veces deja la base igual que mandarlo una.
 */
import type { LogStatus, ProjectStatus } from "../supabase/types";

export type OpPayload =
  | { kind: "habit_log.set"; habitId: string; date: string; status: LogStatus; value: number | null }
  | { kind: "habit_log.delete"; habitId: string; date: string }
  | { kind: "screen_time.set"; date: string; platformId: string; minutes: number }
  | {
      kind: "checkin.set";
      date: string;
      energy: number | null;
      mood: number | null;
      sleepHours: number | null;
      note: string | null;
    }
  | {
      kind: "project_progress.add";
      rowId: string;
      projectId: string;
      date: string;
      units: number;
      note: string | null;
    }
  | { kind: "project_progress.delete"; rowId: string }
  | {
      kind: "project.update";
      projectId: string;
      patch: { status?: ProjectStatus; completed_at?: string | null };
    }
  | {
      kind: "slip_note.add";
      noteId: string;
      habitId: string;
      date: string;
      occurredAt: string;
      trigger: string | null;
      situation: string | null;
      emotion: string | null;
      intensity: number | null;
      plan: string | null;
    };

export type Op = OpPayload & {
  /** Único por cambio. */
  id: string;
  /** Lo que se está cambiando: dos cambios con la misma clave se juntan. */
  key: string;
  /** Cuándo hiciste el cambio (ISO). Decide los conflictos: gana el más reciente. */
  changedAt: string;
  /** Texto corto para avisar si falla ("Lectura (20/12)"). */
  label: string;
  attempts: number;
  /** No reintentar antes de este momento (ms). */
  nextAt: number;
};

export type QueueEntry = { seq: number; op: Op };

/** Clave del objeto que toca el cambio. */
export function opKey(p: OpPayload): string {
  switch (p.kind) {
    case "habit_log.set":
    case "habit_log.delete":
      return `habit_log:${p.habitId}:${p.date}`;
    case "screen_time.set":
      return `screen_time:${p.date}:${p.platformId}`;
    case "checkin.set":
      return `checkin:${p.date}`;
    case "project_progress.add":
    case "project_progress.delete":
      return `project_progress:${p.rowId}`;
    case "project.update":
      return `project:${p.projectId}`;
    case "slip_note.add":
      return `slip_note:${p.noteId}`;
  }
}

/** UUID v4 también fuera de HTTPS (crypto.randomUUID solo existe en contextos seguros). */
export function uuid(): string {
  const c: Crypto = globalThis.crypto;
  if (typeof c.randomUUID === "function") return c.randomUUID();
  const b = c.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export function makeOp(payload: OpPayload, label: string, now: Date = new Date()): Op {
  return { ...payload, id: uuid(), key: opKey(payload), changedAt: now.toISOString(), label, attempts: 0, nextAt: 0 };
}
