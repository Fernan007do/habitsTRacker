import { syncCalendarDay } from "@/lib/calendar-sync";
import { isCronRequest } from "@/lib/cron-auth";
import { DEFAULT_TIMEZONE, isValidTimeZone, todayInTz } from "@/lib/dates";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Cron diario de Vercel (07:00 UTC = 04:00 en Argentina y Paraguay):
 * sincroniza el día que empieza. Ver vercel.json.
 */
export async function GET(request: Request) {
  if (!isCronRequest(request))
    return new Response("No autorizado", { status: 401 });

  const admin = createAdminClient();
  const { data: profiles, error } = await admin
    .from("profiles")
    .select("id, timezone");
  if (error)
    return Response.json({ ok: false, error: error.message }, { status: 500 });

  const results = [];
  for (const p of profiles ?? []) {
    const timezone = isValidTimeZone(p.timezone)
      ? p.timezone
      : DEFAULT_TIMEZONE;
    const today = todayInTz(timezone);
    const r = await syncCalendarDay(admin, {
      userId: p.id,
      timezone,
      today,
      trigger: "cron",
    });
    results.push(
      r.ok
        ? { ok: true, date: today, matched: r.matched }
        : { ok: false, date: today, error: r.error },
    );
  }
  const ok = results.every((r) => r.ok);
  return Response.json({ ok, results }, { status: ok ? 200 : 500 });
}
