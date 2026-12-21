/** Traduce cada cambio de la cola a una llamada a Supabase (con tu sesión y RLS). */
import { createClient } from "../supabase/client";
import type { Op } from "./ops";
import type { SendResult } from "./queue";

type Response = { error: { code?: string; message: string } | null; status: number; data?: unknown };

function normalize(r: Response): SendResult {
  if (r.error) return { ok: false, status: r.status, code: r.error.code, message: r.error.message };
  return { ok: true, applied: r.data !== "stale" };
}

export async function sendOp(op: Op): Promise<SendResult> {
  const db = createClient();
  switch (op.kind) {
    case "habit_log.set":
      return normalize(
        await db.rpc("apply_habit_log", {
          p_habit_id: op.habitId,
          p_date: op.date,
          p_status: op.status,
          p_value: op.value,
          p_changed_at: op.changedAt,
        }),
      );
    case "habit_log.delete":
      return normalize(
        await db.rpc("delete_habit_log", { p_habit_id: op.habitId, p_date: op.date, p_changed_at: op.changedAt }),
      );
    case "screen_time.set":
      return normalize(
        await db.rpc("apply_screen_time", {
          p_date: op.date,
          p_platform_id: op.platformId,
          p_minutes: op.minutes,
          p_changed_at: op.changedAt,
        }),
      );
    case "checkin.set":
      return normalize(
        await db.rpc("apply_checkin", {
          p_date: op.date,
          p_energy: op.energy,
          p_mood: op.mood,
          p_sleep_hours: op.sleepHours,
          p_note: op.note,
          p_changed_at: op.changedAt,
        }),
      );
    case "slip_note.add":
      return normalize(
        await db.rpc("add_slip_note", {
          p_id: op.noteId,
          p_habit_id: op.habitId,
          p_date: op.date,
          p_occurred_at: op.occurredAt,
          p_trigger: op.trigger,
          p_situation: op.situation,
          p_emotion: op.emotion,
          p_intensity: op.intensity,
          p_plan: op.plan,
        }),
      );
    case "project_progress.add":
      // Con el id generado en el celular: si ya llegó, no se vuelve a insertar.
      return normalize(
        await db.from("project_progress").upsert(
          { id: op.rowId, project_id: op.projectId, date: op.date, units_done: op.units, note: op.note },
          { onConflict: "id", ignoreDuplicates: true },
        ),
      );
    case "project_progress.delete":
      return normalize(await db.from("project_progress").delete().eq("id", op.rowId));
    case "project.update":
      return normalize(await db.from("projects").update(op.patch).eq("id", op.projectId));
  }
}
