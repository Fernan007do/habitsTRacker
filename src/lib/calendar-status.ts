import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatSyncTime } from "./calendar";
import { isCalendarConfigured } from "./calendar-sync";
import type { ISODate } from "./dates";
import type { Database } from "./supabase/types";

export type SyncStatus = {
  configured: boolean;
  /** false si todavía no se corrió la migración 0005. */
  ready: boolean;
  /** "hoy 04:07" de la última que anduvo. */
  lastOk: string | null;
  /** Si el último intento falló (y es posterior al último que anduvo). */
  lastFailure: { when: string; error: string } | null;
};

export async function getSyncStatus(
  supabase: SupabaseClient<Database>,
  timezone: string,
  today: ISODate,
): Promise<SyncStatus> {
  const configured = isCalendarConfigured();
  const { data, error } = await supabase
    .from("calendar_syncs")
    .select("ran_at, ok, error")
    .order("ran_at", { ascending: false })
    .limit(20);
  if (error)
    return { configured, ready: false, lastOk: null, lastFailure: null };

  const ok = data.find((s) => s.ok);
  const latest = data[0];
  return {
    configured,
    ready: true,
    lastOk: ok ? formatSyncTime(ok.ran_at, timezone, today) : null,
    lastFailure:
      latest && !latest.ok
        ? {
            when: formatSyncTime(latest.ran_at, timezone, today),
            error: latest.error ?? "Error desconocido.",
          }
        : null,
  };
}
