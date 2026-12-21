import { SyncNote } from "@/components/sync-note";
import { getSyncStatus } from "@/lib/calendar-status";
import { getLoadedAt, getSession, getToday } from "@/lib/data";
import { addDays, startOfMonth, startOfWeek } from "@/lib/dates";
import { needsAttention, projectPace } from "@/lib/projects";
import { ProjectsBanner } from "./projects-banner";
import { TodayView } from "./today-view";

/** Trae todo lo que necesita la pantalla Hoy en paralelo. */
export async function TodayLoader() {
  const { supabase, profile } = await getSession();
  const today = await getToday(profile.timezone);
  const loadedAt = await getLoadedAt();
  const from = [startOfWeek(today), startOfMonth(today)].sort()[0];

  // Calendario: si falta la migración 0005, sigue sin planificados.
  const calendarPromise = Promise.all([
    supabase.from("calendar_plans").select("habit_id, event_title, start_time").eq("date", today),
    getSyncStatus(supabase, profile.timezone, today),
  ]);

  const [habitsRes, categoriesRes, logsRes, pausesRes, checkinRes, platformsRes, screenRes, projectsRes, progressRes, slipsRes] =
    await Promise.all([
    supabase
      .from("habits")
      .select("*")
      .eq("active", true)
      .is("archived_at", null)
      .order("sort_order"),
    supabase.from("categories").select("*").order("sort_order"),
    supabase
      .from("habit_logs")
      .select("habit_id, date, status, value")
      .gte("date", from)
      .lte("date", today),
    supabase
      .from("pauses")
      .select("habit_id, start_date, end_date")
      .lte("start_date", today)
      .gte("end_date", today),
    supabase
      .from("daily_checkins")
      .select("energy, mood, sleep_hours, note")
      .eq("date", today)
      .maybeSingle(),
    supabase.from("platforms").select("id, name, daily_limit_minutes, sort_order").order("sort_order"),
    supabase
      .from("screen_time")
      .select("date, platform_id, minutes")
      .gte("date", addDays(today, -1))
      .lte("date", today),
    supabase
      .from("projects")
      .select("id, name, unit_label, start_date, deadline, total_units, status")
      .eq("status", "active"),
    supabase.from("project_progress").select("project_id, units_done"),
    supabase
      .from("slip_notes")
      .select("trigger")
      .not("trigger", "is", null)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  const error =
    habitsRes.error ??
    categoriesRes.error ??
    logsRes.error ??
    pausesRes.error ??
    checkinRes.error ??
    platformsRes.error ??
    screenRes.error ??
    projectsRes.error ??
    progressRes.error ??
    slipsRes.error;
  if (error) {
    throw new Error(`No se pudieron cargar tus hábitos: ${error.message}`);
  }

  const doneByProject = new Map<string, number>();
  for (const row of progressRes.data ?? []) {
    doneByProject.set(row.project_id, (doneByProject.get(row.project_id) ?? 0) + Number(row.units_done));
  }
  const attention = (projectsRes.data ?? [])
    .map((p) => ({ id: p.id, name: p.name, unit: p.unit_label, pace: projectPace(p, doneByProject.get(p.id) ?? 0, today) }))
    .filter((p) => needsAttention(p.pace))
    .sort((a, b) => (a.pace.daysLeft ?? 999) - (b.pace.daysLeft ?? 999));

  const habits = habitsRes.data ?? [];
  const recentTriggers = [...new Set((slipsRes.data ?? []).map((s) => s.trigger!.trim()).filter(Boolean))];

  const [plansRes, syncStatus] = await calendarPromise;

  return (
    <TodayView
      timezone={profile.timezone}
      loadedAt={loadedAt}
      plans={plansRes.error ? [] : plansRes.data}
      syncNote={<SyncNote status={syncStatus} linkToSettings />}
      banner={<ProjectsBanner projects={attention} />}
      platforms={platformsRes.data ?? []}
      screenEntries={screenRes.data ?? []}
      screenHabitId={habits.find((h) => h.auto_source === "screen_time")?.id ?? null}
      recentTriggers={recentTriggers}
      today={today}
      habits={habits}
      categories={categoriesRes.data ?? []}
      logs={logsRes.data ?? []}
      pauses={pausesRes.data ?? []}
      checkin={checkinRes.data}
    />
  );
}
