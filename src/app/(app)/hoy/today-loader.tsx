import { getSession, getToday } from "@/lib/data";
import { startOfMonth, startOfWeek } from "@/lib/dates";
import { TodayBoard } from "./today-board";

/** Trae todo lo que necesita la pantalla Hoy en paralelo. */
export async function TodayLoader() {
  const { supabase, profile } = await getSession();
  const today = await getToday(profile.timezone);
  const from = [startOfWeek(today), startOfMonth(today)].sort()[0];

  const [habitsRes, categoriesRes, logsRes, pausesRes, checkinRes] = await Promise.all([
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
  ]);

  const error =
    habitsRes.error ?? categoriesRes.error ?? logsRes.error ?? pausesRes.error ?? checkinRes.error;
  if (error) {
    throw new Error(`No se pudieron cargar tus hábitos: ${error.message}`);
  }

  return (
    <TodayBoard
      today={today}
      habits={habitsRes.data ?? []}
      categories={categoriesRes.data ?? []}
      logs={logsRes.data ?? []}
      pauses={pausesRes.data ?? []}
      checkin={checkinRes.data}
    />
  );
}
