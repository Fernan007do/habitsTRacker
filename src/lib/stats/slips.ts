/** "Mis puntos flacos": patrones en las notas de recaída. Puro. */
import { weekdayOf, type ISODate } from "../dates";

export type SlipInput = {
  date: ISODate; // fecha local del registro
  occurred_at: string; // instante (ISO) en que pasó
  trigger: string | null;
  emotion: string | null;
  intensity: number | null;
};

export const TIME_BANDS = [
  { key: "madrugada", label: "Madrugada", from: 0, to: 6 },
  { key: "manana", label: "Mañana", from: 6, to: 12 },
  { key: "tarde", label: "Tarde", from: 12, to: 19 },
  { key: "noche", label: "Noche", from: 19, to: 24 },
] as const;

/** Hora local (0–23) de un instante en una zona horaria. */
export function localHour(iso: string, timezone: string): number {
  const h = new Intl.DateTimeFormat("en-US", { timeZone: timezone, hour: "numeric", hourCycle: "h23" }).format(
    new Date(iso),
  );
  return Number(h) % 24;
}

/** Agrupa textos libres sin distinguir mayúsculas ni espacios; muestra la versión más usada. */
export function topCounts(values: (string | null)[], limit = 5): { label: string; count: number }[] {
  const groups = new Map<string, { count: number; spellings: Map<string, number> }>();
  for (const raw of values) {
    const v = raw?.trim();
    if (!v) continue;
    const key = v.toLocaleLowerCase("es").replace(/\s+/g, " ");
    const g = groups.get(key) ?? { count: 0, spellings: new Map() };
    g.count++;
    g.spellings.set(v, (g.spellings.get(v) ?? 0) + 1);
    groups.set(key, g);
  }
  return [...groups.values()]
    .map((g) => ({
      label: [...g.spellings.entries()].sort((a, b) => b[1] - a[1])[0][0],
      count: g.count,
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "es"))
    .slice(0, limit);
}

const avg = (ns: number[]) => (ns.length ? Math.round((ns.reduce((a, b) => a + b, 0) / ns.length) * 10) / 10 : null);

export type SlipPatterns = {
  total: number;
  triggers: { label: string; count: number }[];
  emotions: { label: string; count: number }[];
  /** Cantidad por día de la semana, 0 = domingo. */
  weekdays: number[];
  bands: { key: string; label: string; count: number }[];
  avgIntensity: number | null;
  /** Horas de sueño promedio: días con recaída vs. días sin. */
  sleep: { slipDays: number | null; otherDays: number | null };
  /** Minutos de pantalla promedio: días con recaída vs. días sin. */
  screen: { slipDays: number | null; otherDays: number | null };
};

export function slipPatterns(
  slips: SlipInput[],
  timezone: string,
  sleepByDate: Map<ISODate, number>,
  screenByDate: Map<ISODate, number>,
): SlipPatterns {
  const weekdays = [0, 0, 0, 0, 0, 0, 0];
  const bands = TIME_BANDS.map((b) => ({ key: b.key, label: b.label, count: 0 }));
  const slipDates = new Set<ISODate>();

  for (const s of slips) {
    weekdays[weekdayOf(s.date)]++;
    slipDates.add(s.date);
    const h = localHour(s.occurred_at, timezone);
    const i = TIME_BANDS.findIndex((b) => h >= b.from && h < b.to);
    bands[i].count++;
  }

  const split = (byDate: Map<ISODate, number>) => {
    const slipVals: number[] = [];
    const other: number[] = [];
    for (const [d, v] of byDate) (slipDates.has(d) ? slipVals : other).push(v);
    return { slipDays: avg(slipVals), otherDays: avg(other) };
  };

  return {
    total: slips.length,
    triggers: topCounts(slips.map((s) => s.trigger)),
    emotions: topCounts(slips.map((s) => s.emotion)),
    weekdays,
    bands,
    avgIntensity: avg(slips.map((s) => s.intensity).filter((n): n is number => n != null)),
    sleep: split(sleepByDate),
    screen: split(screenByDate),
  };
}
