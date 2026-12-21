/** Tiempo de pantalla: límites, serie semanal y comparaciones. Puro. */
import { addDays, eachDay, shortDayLabel, startOfMonth, startOfPrevMonth, startOfWeek, endOfMonth, type ISODate } from "./dates";
import type { LogStatus, Platform, ScreenTime } from "./supabase/types";

export type Entry = Pick<ScreenTime, "date" | "platform_id" | "minutes">;
export type PlatformLite = Pick<Platform, "id" | "name" | "daily_limit_minutes" | "sort_order">;

/** Plataformas que se pasaron de su límite ese día. */
export function overLimit(dayEntries: Entry[], platforms: PlatformLite[]): PlatformLite[] {
  const byId = new Map(platforms.map((p) => [p.id, p]));
  return dayEntries
    .map((e) => ({ e, p: byId.get(e.platform_id) }))
    .filter(({ e, p }) => p && p.daily_limit_minutes != null && e.minutes > p.daily_limit_minutes)
    .map(({ p }) => p!);
}

/**
 * Registro del hábito automático "Pantallas bajo control" para un día:
 * pasarse en cualquier plataforma = 'occurred' (falla); si no, 'done' (bajo control).
 * El valor guarda el total de minutos.
 */
export function screenHabitLog(
  dayEntries: Entry[],
  platforms: PlatformLite[],
): { status: Extract<LogStatus, "occurred" | "done">; value: number } {
  const total = dayEntries.reduce((s, e) => s + e.minutes, 0);
  return { status: overLimit(dayEntries, platforms).length ? "occurred" : "done", value: total };
}

export function totalLimit(platforms: PlatformLite[]): number | null {
  const limits = platforms.map((p) => p.daily_limit_minutes).filter((l): l is number => l != null);
  return limits.length ? limits.reduce((a, b) => a + b, 0) : null;
}

export type DayRow = { date: ISODate; label: string; total: number; hasData: boolean } & Record<string, number | string | boolean>;

/** Últimos 7 días (hasta hoy), una columna por plataforma. */
export function lastSevenDays(entries: Entry[], platforms: PlatformLite[], today: ISODate): DayRow[] {
  return eachDay(addDays(today, -6), today).map((date) => {
    const row: DayRow = { date, label: shortDayLabel(date), total: 0, hasData: false };
    for (const p of platforms) row[p.id] = 0;
    for (const e of entries) {
      if (e.date !== date) continue;
      row[e.platform_id] = e.minutes;
      row.total += e.minutes;
      row.hasData = true;
    }
    return row;
  });
}

/** Promedio diario de minutos totales entre dos fechas, solo días con datos. */
export function dailyAverage(entries: Entry[], from: ISODate, to: ISODate): number | null {
  const byDay = new Map<ISODate, number>();
  for (const e of entries) {
    if (e.date < from || e.date > to) continue;
    byDay.set(e.date, (byDay.get(e.date) ?? 0) + e.minutes);
  }
  if (byDay.size === 0) return null;
  return Math.round([...byDay.values()].reduce((a, b) => a + b, 0) / byDay.size);
}

export function screenComparisons(entries: Entry[], today: ISODate) {
  const week = startOfWeek(today);
  const prevMonth = startOfPrevMonth(today);
  return {
    thisWeek: dailyAverage(entries, week, today),
    lastWeek: dailyAverage(entries, addDays(week, -7), addDays(week, -1)),
    thisMonth: dailyAverage(entries, startOfMonth(today), today),
    lastMonth: dailyAverage(entries, prevMonth, endOfMonth(prevMonth)),
  };
}

/** "1 h 25 min" */
export function formatMinutes(m: number): string {
  const h = Math.floor(m / 60);
  const min = Math.round(m % 60);
  if (h === 0) return `${min} min`;
  return min ? `${h} h ${min} min` : `${h} h`;
}

/**
 * Series para el gráfico apilado: hasta 5 plataformas con color propio;
 * si hay más, las restantes se suman en "Otras" (nunca se repite un color).
 */
export function chartSeries(
  entries: Entry[],
  platforms: PlatformLite[],
  today: ISODate,
): {
  rows: DayRow[];
  series: { key: string; name: string; limit: number | null; weekAvg: number | null }[];
} {
  const sorted = [...platforms].sort((a, b) => a.sort_order - b.sort_order);
  const shown = sorted.length > 5 ? sorted.slice(0, 4) : sorted;
  const folded = sorted.length > 5 ? sorted.slice(4) : [];

  const rows = lastSevenDays(entries, sorted, today).map((row) => {
    if (!folded.length) return row;
    const out: DayRow = { ...row, otras: 0 };
    for (const p of folded) {
      out.otras = (out.otras as number) + (row[p.id] as number);
      delete out[p.id];
    }
    return out;
  });

  const daysWithData = rows.filter((r) => r.hasData).length;
  const avgOf = (key: string) =>
    daysWithData ? Math.round(rows.reduce((s, r) => s + ((r[key] as number) || 0), 0) / daysWithData) : null;

  const series = shown.map((p) => ({ key: p.id, name: p.name, limit: p.daily_limit_minutes, weekAvg: avgOf(p.id) }));
  if (folded.length) {
    const limits = folded.map((p) => p.daily_limit_minutes).filter((l): l is number => l != null);
    series.push({
      key: "otras",
      name: "Otras",
      limit: limits.length ? limits.reduce((a, b) => a + b, 0) : null,
      weekAvg: avgOf("otras"),
    });
  }
  return { rows, series };
}
