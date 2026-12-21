"use server";

import { isCalendarConfigured, syncCalendarDay } from "@/lib/calendar-sync";
import { getSyncStatus, type SyncStatus } from "@/lib/calendar-status";
import { getSession, getToday } from "@/lib/data";

/** Para no reintentar en cada apertura si Google está caído. */
const OPEN_RETRY_MINUTES = 10;

/**
 * Respaldo del cron: al abrir la app, si la sincronización de HOY no anduvo
 * todavía (no corrió o falló), la hace una vez. Si ya anduvo, no hace nada.
 */
export async function ensureTodaySync(): Promise<{ ran: boolean; ok?: boolean }> {
  if (!isCalendarConfigured()) return { ran: false };
  const { supabase, userId, profile } = await getSession();
  const today = await getToday(profile.timezone);

  const { data, error } = await supabase
    .from("calendar_syncs")
    .select("ok, ran_at, trigger")
    .eq("date", today)
    .order("ran_at", { ascending: false })
    .limit(20);
  if (error) return { ran: false }; // falta la migración 0005
  if (data.some((s) => s.ok)) return { ran: false };

  const lastOpen = data.find((s) => s.trigger === "open");
  if (lastOpen && Date.now() - Date.parse(lastOpen.ran_at) < OPEN_RETRY_MINUTES * 60_000) {
    return { ran: false };
  }

  const result = await syncCalendarDay(supabase, { userId, timezone: profile.timezone, today, trigger: "open" });
  return { ran: true, ok: result.ok };
}

/** Botón "Sincronizar" de Ajustes: siempre sincroniza, haya corrido o no. */
export async function syncNow(): Promise<{ ok: boolean; message: string; status: SyncStatus }> {
  const { supabase, userId, profile } = await getSession();
  const today = await getToday(profile.timezone);
  const result = await syncCalendarDay(supabase, { userId, timezone: profile.timezone, today, trigger: "manual" });
  const status = await getSyncStatus(supabase, profile.timezone, today);
  if (!result.ok) return { ok: false, message: result.error, status };
  const message =
    result.matched === 0
      ? `Listo. Hoy hay ${result.events} ${result.events === 1 ? "evento" : "eventos"}, ninguno coincide con tus hábitos.`
      : `Listo. ${result.matched} ${result.matched === 1 ? "hábito planificado" : "hábitos planificados"} para hoy.`;
  return { ok: true, message, status };
}
