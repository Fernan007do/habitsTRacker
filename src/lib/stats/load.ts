import "server-only";
import { getSession, getToday } from "../data";
import { todayInTz } from "../dates";
import type { LogLite } from "../habits";
import type { Category, Habit, Pause } from "../supabase/types";
import { indexLogs, type LogIndex, type StatsHabit } from "./core";

const PAGE = 1000; // límite de filas por consulta de Supabase

export type StatsContext = {
  today: string;
  timezone: string;
  habits: (Habit & StatsHabit)[];
  categories: Category[];
  logs: LogLite[];
  index: LogIndex;
  pauses: Pause[];
};

/** Trae todo el historial necesario para rachas y estadísticas. */
export async function loadStatsContext(): Promise<StatsContext> {
  const { supabase, profile } = await getSession();
  const today = await getToday(profile.timezone);

  const fetchLogs = async () => {
    const all: LogLite[] = [];
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await supabase
        .from("habit_logs")
        .select("habit_id, date, status, value")
        .lte("date", today)
        .order("date")
        .order("habit_id")
        .range(from, from + PAGE - 1);
      if (error) throw new Error(`No se pudieron cargar tus registros: ${error.message}`);
      all.push(...data);
      if (data.length < PAGE) return all;
    }
  };

  const [habitsRes, categoriesRes, pausesRes, logs] = await Promise.all([
    supabase.from("habits").select("*").is("archived_at", null).eq("active", true).order("sort_order"),
    supabase.from("categories").select("*").order("sort_order"),
    supabase.from("pauses").select("*"),
    fetchLogs(),
  ]);
  const error = habitsRes.error ?? categoriesRes.error ?? pausesRes.error;
  if (error) throw new Error(`No se pudieron cargar tus estadísticas: ${error.message}`);

  // Primer día de cada hábito: su creación (en tu zona horaria) o su primer registro.
  const firstLog = new Map<string, string>();
  for (const l of logs) if (!firstLog.has(l.habit_id)) firstLog.set(l.habit_id, l.date);

  const habits = (habitsRes.data ?? []).map((h) => {
    const created = todayInTz(profile.timezone, new Date(h.created_at));
    const first = firstLog.get(h.id);
    return { ...h, start: first && first < created ? first : created };
  });

  return {
    today,
    timezone: profile.timezone,
    habits,
    categories: categoriesRes.data ?? [],
    logs,
    index: indexLogs(logs),
    pauses: pausesRes.data ?? [],
  };
}
