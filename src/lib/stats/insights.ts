/**
 * Insights automáticos: frases cortas calculadas de tus datos (funciones puras).
 * Solo se muestran si hay datos suficientes y la diferencia es clara;
 * mejor no decir nada que decir algo que es ruido.
 */
import {
  addDays,
  eachDay,
  startOfWeek,
  weekdayOf,
  type ISODate,
} from "../dates";
import { dayScore, periodActual, type LogIndex, type StatsHabit } from "./core";
import type { PauseLite } from "../habits";
import type { StreakResult } from "./streaks";

export type Insight = {
  key: string;
  tone: "good" | "bad" | "neutral";
  text: string;
  /** Para ordenar: cuánto pesa la diferencia encontrada. */
  weight: number;
};

export type InsightInput = {
  today: ISODate;
  habits: StatsHabit[];
  index: LogIndex;
  pauses: PauseLite[];
  streaks: Map<string, StreakResult>;
  /** Horas dormidas por día (del check-in). */
  sleep: Map<ISODate, number>;
  /** Minutos totales de pantalla por día. */
  screen: Map<ISODate, number>;
  screenLimit: number | null;
};

const WEEKDAY_NAMES = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
];
/** Ventana para comparar días: últimas 8 semanas, sin contar hoy (todavía no terminó). */
export const WINDOW_DAYS = 56;
/** Mínimo de días en cada grupo para animarse a comparar. */
export const MIN_SAMPLES = 4;

const pct = (x: number) => `${Math.round(x * 100)}%`;
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const lowerFirst = (s: string) =>
  /^\p{Lu}\p{Ll}/u.test(s) ? s[0].toLowerCase() + s.slice(1) : s;

const SINGULAR: Record<StreakResult["unit"], string> = {
  días: "día",
  semanas: "semana",
  meses: "mes",
};

/** Porcentaje cumplido de cada día de la ventana (solo días con algo para hacer). */
export function dailyRates(i: InsightInput): Map<ISODate, number> {
  const out = new Map<ISODate, number>();
  const tracked = i.habits.filter(
    (h) => h.kind === "positive" && !h.auto_source,
  );
  if (!tracked.length) return out;
  const earliest = tracked.reduce(
    (min, h) => (h.start < min ? h.start : min),
    tracked[0].start,
  );
  const from = addDays(i.today, -WINDOW_DAYS);
  const to = addDays(i.today, -1);
  for (const d of eachDay(from < earliest ? earliest : from, to)) {
    const s = dayScore(i.habits, i.index, i.pauses, d, i.today);
    if (s.total > 0) out.set(d, s.done / s.total);
  }
  return out;
}

/** Compara el cumplimiento de los días que cumplen `pick` (true/false); null = sin dato. */
function split(
  rates: Map<ISODate, number>,
  pick: (d: ISODate) => boolean | null,
) {
  const yes: number[] = [];
  const no: number[] = [];
  for (const [d, r] of rates) {
    const p = pick(d);
    if (p === true) yes.push(r);
    else if (p === false) no.push(r);
  }
  if (yes.length < MIN_SAMPLES || no.length < MIN_SAMPLES) return null;
  return { yes: avg(yes), no: avg(no) };
}

export function weekdayInsights(rates: Map<ISODate, number>): Insight[] {
  const groups = new Map<number, number[]>();
  for (const [d, r] of rates) {
    const w = weekdayOf(d);
    groups.set(w, [...(groups.get(w) ?? []), r]);
  }
  const eligible = [...groups]
    .filter(([, rs]) => rs.length >= 3)
    .map(([w, rs]) => ({ w, avg: avg(rs) }));
  if (eligible.length < 4) return [];
  const overall = avg([...rates.values()]);
  const worst = eligible.reduce((a, b) => (b.avg < a.avg ? b : a));
  const bestDay = eligible.reduce((a, b) => (b.avg > a.avg ? b : a));
  const out: Insight[] = [];
  if (overall - worst.avg >= 0.1) {
    out.push({
      key: "peor_dia",
      tone: "bad",
      text: `Tu peor día es el ${WEEKDAY_NAMES[worst.w]}: cumplís ${pct(worst.avg)} contra ${pct(overall)} en promedio.`,
      weight: overall - worst.avg,
    });
  }
  if (bestDay.avg - overall >= 0.1 && bestDay.w !== worst.w) {
    out.push({
      key: "mejor_dia",
      tone: "good",
      text: `Tu mejor día es el ${WEEKDAY_NAMES[bestDay.w]}: cumplís ${pct(bestDay.avg)}.`,
      weight: (bestDay.avg - overall) * 0.8,
    });
  }
  return out;
}

export function sleepInsight(
  rates: Map<ISODate, number>,
  sleep: Map<ISODate, number>,
): Insight | null {
  const r = split(rates, (d) => (sleep.has(d) ? sleep.get(d)! < 7 : null));
  if (!r || r.no - r.yes < 0.08 || r.no === 0) return null;
  const less = Math.round(((r.no - r.yes) / r.no) * 100);
  return {
    key: "sueno",
    tone: "bad",
    text: `Cuando dormís menos de 7 h cumplís un ${less}% menos (${pct(r.yes)} contra ${pct(r.no)}).`,
    weight: r.no - r.yes,
  };
}

export function screenInsight(
  rates: Map<ISODate, number>,
  screen: Map<ISODate, number>,
  limit: number | null,
): Insight | null {
  if (limit === null) return null;
  const r = split(rates, (d) =>
    screen.has(d) ? screen.get(d)! > limit : null,
  );
  if (!r || r.no - r.yes < 0.08 || r.no === 0) return null;
  const less = Math.round(((r.no - r.yes) / r.no) * 100);
  return {
    key: "pantallas",
    tone: "bad",
    text: `Los días que te pasás del límite de pantallas cumplís un ${less}% menos (${pct(r.yes)} contra ${pct(r.no)}).`,
    weight: r.no - r.yes,
  };
}

/** Semanas seguidas subiendo (o bajando) en hábitos de cantidad, mirando semanas ya cerradas. */
export function trendInsights(i: InsightInput, weeks = 6): Insight[] {
  const lastClosed = addDays(startOfWeek(i.today), -7);
  const out: Insight[] = [];
  for (const h of i.habits) {
    if (h.kind !== "positive" || h.measure !== "quantity" || h.auto_source)
      continue;
    const totals: number[] = [];
    for (let k = weeks - 1; k >= 0; k--) {
      const monday = addDays(lastClosed, -7 * k);
      if (monday < startOfWeek(h.start)) continue;
      totals.push(
        periodActual(
          { ...h, target_period: "weekly" },
          i.index,
          monday,
          i.today,
        ),
      );
    }
    let up = 0;
    while (
      up + 1 < totals.length &&
      totals[totals.length - 1 - up] > totals[totals.length - 2 - up]
    )
      up++;
    let down = 0;
    while (
      down + 1 < totals.length &&
      totals[totals.length - 1 - down] < totals[totals.length - 2 - down]
    )
      down++;
    const name = lowerFirst(h.name);
    if (up >= 3) {
      out.push({
        key: `sube_${h.id}`,
        tone: "good",
        text: `Llevás ${up} semanas seguidas subiendo en ${name}.`,
        weight: 0.2 + up * 0.03,
      });
    } else if (down >= 3) {
      out.push({
        key: `baja_${h.id}`,
        tone: "bad",
        text: `Hace ${down} semanas que ${name} viene bajando.`,
        weight: 0.2 + down * 0.03,
      });
    }
  }
  return out;
}

/** Récords de racha: estás en tu mejor marca, o te falta poco para igualarla. */
export function recordInsights(i: InsightInput): Insight[] {
  const out: Insight[] = [];
  for (const h of i.habits) {
    if (h.auto_source) continue;
    const s = i.streaks.get(h.id);
    if (!s || s.current < 3) continue;
    const name = lowerFirst(h.name);
    if (h.kind === "negative") {
      if (s.current >= 7) {
        out.push({
          key: `limpio_${h.id}`,
          tone: "good",
          text: `Llevás ${s.current} días limpio de ${name}.`,
          weight: 0.15,
        });
      }
      continue;
    }
    if (s.current === s.best && s.best >= 7) {
      out.push({
        key: `record_${h.id}`,
        tone: "good",
        text: `Estás en tu mejor racha de ${name}: ${s.current} ${s.unit}.`,
        weight: 0.25,
      });
    } else if (s.best > s.current && s.best - s.current <= 3) {
      const n = s.best - s.current;
      out.push({
        key: `cerca_${h.id}`,
        tone: "neutral",
        text: `Te ${n === 1 ? "falta" : "faltan"} ${n} ${n === 1 ? SINGULAR[s.unit] : s.unit} para igualar tu récord en ${name} (${s.best}).`,
        weight: 0.3,
      });
    }
  }
  return out;
}

export function buildInsights(i: InsightInput, limit = 4): Insight[] {
  const rates = dailyRates(i);
  const all = [
    ...weekdayInsights(rates),
    sleepInsight(rates, i.sleep),
    screenInsight(rates, i.screen, i.screenLimit),
    ...trendInsights(i),
    ...recordInsights(i),
  ].filter((x): x is Insight => x !== null);
  return all.sort((a, b) => b.weight - a.weight).slice(0, limit);
}
