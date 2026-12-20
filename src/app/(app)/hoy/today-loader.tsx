import { getSession } from "@/lib/data";
import { startOfMonth, startOfWeek, todayInTz } from "@/lib/dates";
import { TodayBoard } from "./today-board";

/** Trae todo lo que necesita la pantalla Hoy en paralelo. */
export async function TodayLoader() {
  const { supabase, profile } = await getSession();
  const today = todayInTz(profile.timezone);
  const from = [startOfWeek(today), startOfMonth(today)].sort()[0];

  const [habitsRes, categoriesRes, logsRes, pausesRes] = await Promise.all([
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
  ]);

  const error = habitsRes.error ?? categoriesRes.error ?? logsRes.error ?? pausesRes.error;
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
    />
  );
}
