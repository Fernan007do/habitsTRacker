import { isCronRequest } from "@/lib/cron-auth";
import { DEFAULT_TIMEZONE, isValidTimeZone, todayInTz } from "@/lib/dates";
import { isPushConfigured, sendPushToUser } from "@/lib/push";
import { pendingToday, reminderMessage } from "@/lib/reminder";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Cron diario de Vercel a las 00:00 UTC = 21:00 en Argentina y Paraguay.
 * Si te falta algo de hoy, te manda una notificación. Si no, no molesta.
 */
export async function GET(request: Request) {
  if (!isCronRequest(request))
    return new Response("No autorizado", { status: 401 });
  if (!isPushConfigured())
    return Response.json({ ok: true, skipped: "sin claves VAPID" });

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

    const [subs, habits, logs, pauses, plans, checkin] = await Promise.all([
      admin
        .from("push_subscriptions")
        .select("id", { count: "exact", head: true })
        .eq("user_id", p.id),
      admin
        .from("habits")
        .select("*")
        .eq("user_id", p.id)
        .eq("active", true)
        .is("archived_at", null),
      admin
        .from("habit_logs")
        .select("habit_id, date, status, value")
        .eq("user_id", p.id)
        .eq("date", today),
      admin
        .from("pauses")
        .select("habit_id, start_date, end_date")
        .eq("user_id", p.id)
        .lte("start_date", today)
        .gte("end_date", today),
      admin
        .from("calendar_plans")
        .select("habit_id")
        .eq("user_id", p.id)
        .eq("date", today),
      admin
        .from("daily_checkins")
        .select("id")
        .eq("user_id", p.id)
        .eq("date", today)
        .maybeSingle(),
    ]);
    if (!subs.count) {
      results.push({ skipped: "sin dispositivos" });
      continue;
    }
    const pending = pendingToday(
      habits.data ?? [],
      logs.data ?? [],
      pauses.data ?? [],
      new Set((plans.data ?? []).map((x) => x.habit_id)),
      today,
    );
    const message = reminderMessage(
      pending.map((h) => h.name),
      Boolean(checkin.data),
    );
    if (!message) {
      results.push({ skipped: "día completo" });
      continue;
    }
    results.push(await sendPushToUser(admin, p.id, message));
  }
  return Response.json({ ok: true, results });
}
