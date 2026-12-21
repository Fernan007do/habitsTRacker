import "server-only";
import ical from "node-ical";
import type { SupabaseClient } from "@supabase/supabase-js";
import { eventsOnDay, matchPlans } from "./calendar";
import type { ISODate } from "./dates";
import type { Database, SyncTrigger } from "./supabase/types";

export type SyncResult =
  | { ok: true; ranAt: string; events: number; matched: number }
  | { ok: false; ranAt: string; error: string };

const FETCH_TIMEOUT_MS = 15_000;

export const isCalendarConfigured = () =>
  Boolean(process.env.GOOGLE_CALENDAR_ICS_URL);

/** Baja el calendario. Los mensajes de error nunca incluyen la URL (es secreta). */
async function fetchCalendar(): Promise<string> {
  const url = process.env.GOOGLE_CALENDAR_ICS_URL;
  if (!url) throw new Error("Falta configurar GOOGLE_CALENDAR_ICS_URL.");
  let res: Response;
  try {
    res = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch {
    throw new Error("No se pudo conectar con Google Calendar.");
  }
  if (!res.ok) {
    throw new Error(
      res.status === 404 || res.status === 403
        ? "Google rechazó la dirección del calendario. ¿La regeneraste? Actualizá GOOGLE_CALENDAR_ICS_URL."
        : `Google Calendar respondió con error ${res.status}.`,
    );
  }
  return res.text();
}

/**
 * Sincroniza HOY: deja en calendar_plans exactamente los hábitos que el
 * calendario planifica para hoy. Nunca toca habit_logs: planificado no es hecho.
 * Funciona con el cliente del usuario (RLS) o con el admin (cron), por eso
 * filtra siempre por user_id.
 */
export async function syncCalendarDay(
  supabase: SupabaseClient<Database>,
  {
    userId,
    timezone,
    today,
    trigger,
  }: { userId: string; timezone: string; today: ISODate; trigger: SyncTrigger },
): Promise<SyncResult> {
  const ranAt = new Date().toISOString();
  try {
    const text = await fetchCalendar();
    let events;
    try {
      events = eventsOnDay(ical.sync.parseICS(text), today, timezone);
    } catch {
      throw new Error(
        "El calendario llegó, pero no se pudo leer (¿es la dirección iCal?).",
      );
    }

    const { data: habits, error: habitsError } = await supabase
      .from("habits")
      .select("id, kind, calendar_keywords")
      .eq("user_id", userId)
      .eq("active", true)
      .is("archived_at", null);
    if (habitsError)
      throw new Error(
        `No se pudieron leer los hábitos: ${habitsError.message}`,
      );

    const plans = matchPlans(events, habits ?? []);
    const keep = plans.map((p) => p.habitId);

    // Lo que ya no está en el calendario deja de estar planificado.
    let del = supabase
      .from("calendar_plans")
      .delete()
      .eq("user_id", userId)
      .eq("date", today);
    if (keep.length) del = del.not("habit_id", "in", `(${keep.join(",")})`);
    const { error: delError } = await del;
    if (delError)
      throw new Error(
        `No se pudieron actualizar los planificados: ${delError.message}`,
      );

    if (plans.length) {
      const { error } = await supabase.from("calendar_plans").upsert(
        plans.map((p) => ({
          user_id: userId,
          habit_id: p.habitId,
          date: today,
          event_title: p.title,
          start_time: p.start,
        })),
        { onConflict: "habit_id,date" },
      );
      if (error)
        throw new Error(
          `No se pudieron guardar los planificados: ${error.message}`,
        );
    }

    await supabase.from("calendar_syncs").insert({
      user_id: userId,
      date: today,
      ran_at: ranAt,
      trigger,
      ok: true,
      events: events.length,
      matched: plans.length,
    });
    return { ok: true, ranAt, events: events.length, matched: plans.length };
  } catch (e) {
    const error =
      e instanceof Error ? e.message : "Error desconocido al sincronizar.";
    await supabase
      .from("calendar_syncs")
      .insert({
        user_id: userId,
        date: today,
        ran_at: ranAt,
        trigger,
        ok: false,
        error,
      });
    return { ok: false, ranAt, error };
  }
}
