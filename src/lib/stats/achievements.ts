/**
 * Logros: catálogo y evaluación (funciones puras).
 * Cada logro devuelve su progreso (actual / meta); está ganado cuando
 * actual >= meta. Si depende de un hábito que no existe, no aplica (null).
 * Una vez desbloqueado queda guardado en la base aunque después cambien los datos.
 */
import {
  addDays,
  eachDay,
  endOfMonth,
  startOfMonth,
  weekdayOf,
  type ISODate,
} from "../dates";
import { isCompleted, isPausedOn, type PauseLite } from "../habits";
import { dayScore, periodActual, type LogIndex, type StatsHabit } from "./core";
import type { StreakResult } from "./streaks";
import { levelFor } from "./xp";

export type AchievementHabit = StatsHabit & { seed_key: string | null };

export type AchievementInput = {
  today: ISODate;
  habits: AchievementHabit[];
  index: LogIndex;
  pauses: PauseLite[];
  streaks: Map<string, StreakResult>;
  xp: number;
  perfectWeeks: number;
  /** completedOn: día (en tu zona) en que se marcó cumplido. */
  projects: {
    status: "active" | "done" | "archived";
    deadline: ISODate | null;
    completedOn: ISODate | null;
  }[];
  checkinDates: ISODate[];
  slipNotes: number;
};

export type AchievementProgress = {
  current: number;
  target: number;
  unit?: string;
};

export type AchievementDef = {
  key: string;
  title: string;
  description: string;
  evaluate: (i: AchievementInput) => AchievementProgress | null;
};

export type AchievementStatus = Omit<AchievementDef, "evaluate"> & {
  earned: boolean;
  /** null: no aplica (falta el hábito del que depende). */
  progress: AchievementProgress | null;
};

// ---------------------------------------------------------------------------
// Ayudas
// ---------------------------------------------------------------------------
const bySeed = (i: AchievementInput, key: string) =>
  i.habits.find((h) => h.seed_key === key) ?? null;
const best = (i: AchievementInput, h: StatsHabit) =>
  i.streaks.get(h.id)?.best ?? 0;
const flag = (ok: boolean): AchievementProgress => ({
  current: ok ? 1 : 0,
  target: 1,
});
const capped = (
  current: number,
  target: number,
  unit?: string,
): AchievementProgress => ({
  current: Math.min(current, target),
  target,
  unit,
});

/** Pasa una cantidad a horas según la unidad del hábito (null si no es tiempo). */
export function toHours(value: number, unit: string | null): number | null {
  const u = unit?.trim().toLowerCase();
  if (u === "h" || u === "hs" || u === "horas") return value;
  if (u === "min" || u === "minutos") return value / 60;
  return null;
}

/** Mayor total mensual (en horas) de un hábito de cantidad. */
export function bestMonthHours(
  h: StatsHabit,
  index: LogIndex,
  today: ISODate,
): number {
  const byMonth = new Map<ISODate, number>();
  for (const [date, log] of index.get(h.id) ?? []) {
    if (date > today) continue;
    const m = startOfMonth(date);
    byMonth.set(m, (byMonth.get(m) ?? 0) + (Number(log.value) || 0));
  }
  const top = Math.max(0, ...byMonth.values());
  return Math.round((toHours(top, h.unit) ?? 0) * 10) / 10;
}

/** Racha más larga de fechas consecutivas. */
export function longestRun(dates: ISODate[]): number {
  const sorted = [...new Set(dates)].sort();
  let bestRun = 0;
  let run = 0;
  for (let k = 0; k < sorted.length; k++) {
    run = k > 0 && addDays(sorted[k - 1], 1) === sorted[k] ? run + 1 : 1;
    bestRun = Math.max(bestRun, run);
  }
  return bestRun;
}

/**
 * "Un mes entero" cumpliendo una meta semanal: todas las semanas que
 * arrancan (lunes) dentro del mes llegaron a la meta. Las semanas con pausa
 * no cuentan para ningún lado, pero tiene que haber al menos 3 cumplidas.
 * Devuelve también el avance del mes actual.
 */
export function fullMonthOfWeeklyGoal(
  h: StatsHabit,
  index: LogIndex,
  pauses: PauseLite[],
  today: ISODate,
): { earned: boolean; thisMonth: { met: number; weeks: number } } {
  const target = h.target_value ?? 1;
  const mondaysOf = (month: ISODate) =>
    eachDay(month, endOfMonth(month)).filter((d) => weekdayOf(d) === 1);

  const evalMonth = (month: ISODate) => {
    let met = 0;
    let missed = 0;
    const mondays = mondaysOf(month);
    for (const monday of mondays) {
      const paused = eachDay(monday, addDays(monday, 6)).some((d) =>
        isPausedOn(h.id, d, pauses),
      );
      if (paused) continue;
      if (periodActual(h, index, monday, today) >= target) met++;
      else missed++;
    }
    return { met, missed, weeks: mondays.length };
  };

  let earned = false;
  for (
    let m = startOfMonth(h.start);
    m <= today;
    m = startOfMonth(addDays(endOfMonth(m), 1))
  ) {
    const r = evalMonth(m);
    if (r.missed === 0 && r.met >= 3) {
      earned = true;
      break;
    }
  }
  const now = evalMonth(startOfMonth(today));
  return { earned, thisMonth: { met: now.met, weeks: now.weeks } };
}

// ---------------------------------------------------------------------------
// Catálogo
// ---------------------------------------------------------------------------
export const ACHIEVEMENTS: AchievementDef[] = [
  {
    key: "primer_paso",
    title: "Primer paso",
    description: "Cumplí un hábito por primera vez.",
    evaluate: (i) =>
      flag(
        i.habits.some(
          (h) =>
            h.kind === "positive" &&
            [...(i.index.get(h.id)?.entries() ?? [])].some(
              ([d, l]) => d <= i.today && isCompleted(l.status),
            ),
        ),
      ),
  },
  {
    key: "dia_perfecto",
    title: "Día perfecto",
    description: "Cumplí todo lo de un día.",
    evaluate: (i) => {
      const tracked = i.habits.filter(
        (h) => h.kind === "positive" && !h.auto_source,
      );
      if (!tracked.length) return null;
      const from = tracked.reduce(
        (min, h) => (h.start < min ? h.start : min),
        tracked[0].start,
      );
      if (from > i.today) return flag(false);
      return flag(
        eachDay(from, i.today).some((d) => {
          const s = dayScore(i.habits, i.index, i.pauses, d, i.today);
          return s.total > 0 && s.done === s.total;
        }),
      );
    },
  },
  {
    key: "primera_semana",
    title: "Primera semana",
    description: "7 días seguidos de lectura diaria.",
    evaluate: (i) => {
      const h = bySeed(i, "lectura");
      return h && capped(best(i, h), 7, "días");
    },
  },
  {
    key: "semana_perfecta",
    title: "Semana perfecta",
    description: "Cerrá una semana con todo cumplido.",
    evaluate: (i) => flag(i.perfectWeeks > 0),
  },
  {
    key: "constante",
    title: "Constante",
    description: "Un mes entero cumpliendo los entrenamientos de cada semana.",
    evaluate: (i) => {
      const h = bySeed(i, "entrenamiento");
      if (!h || h.target_period !== "weekly") return null;
      const r = fullMonthOfWeeklyGoal(h, i.index, i.pauses, i.today);
      const weeks = r.thisMonth.weeks;
      return {
        current: r.earned ? weeks : Math.min(r.thisMonth.met, weeks),
        target: weeks,
        unit: "semanas",
      };
    },
  },
  {
    key: "siembra_constante",
    title: "Siembra constante",
    description: "4 semanas seguidas cumpliendo la meta de predicación.",
    evaluate: (i) => {
      const h = bySeed(i, "predicacion");
      return h && capped(best(i, h), 4, "semanas");
    },
  },
  {
    key: "sembrador",
    title: "Sembrador",
    description: "50 h de predicación en un mes.",
    evaluate: (i) => {
      const h = bySeed(i, "predicacion");
      if (!h || toHours(1, h.unit) === null) return null;
      return capped(bestMonthHours(h, i.index, i.today), 50, "h");
    },
  },
  {
    key: "melomano",
    title: "Melómano",
    description: "10 h de guitarra en un mes.",
    evaluate: (i) => {
      const h = bySeed(i, "guitarra");
      if (!h || toHours(1, h.unit) === null) return null;
      return capped(bestMonthHours(h, i.index, i.today), 10, "h");
    },
  },
  {
    key: "habito_de_hierro",
    title: "Hábito de hierro",
    description: "30 días seguidos en un hábito diario.",
    evaluate: (i) => {
      const daily = i.habits.filter(
        (h) =>
          h.kind === "positive" &&
          !h.auto_source &&
          h.target_period === "daily",
      );
      if (!daily.length) return null;
      return capped(Math.max(...daily.map((h) => best(i, h))), 30, "días");
    },
  },
  {
    key: "centenario",
    title: "Centenario",
    description: "100 días seguidos en un hábito diario.",
    evaluate: (i) => {
      const daily = i.habits.filter(
        (h) =>
          h.kind === "positive" &&
          !h.auto_source &&
          h.target_period === "daily",
      );
      if (!daily.length) return null;
      return capped(Math.max(...daily.map((h) => best(i, h))), 100, "días");
    },
  },
  {
    key: "limpio_30",
    title: "Limpio 30",
    description: "30 días seguidos sin un hábito a evitar.",
    evaluate: (i) => {
      const neg = i.habits.filter(
        (h) => h.kind === "negative" && !h.auto_source,
      );
      if (!neg.length) return null;
      return capped(Math.max(...neg.map((h) => best(i, h))), 30, "días");
    },
  },
  {
    key: "pantallas_a_raya",
    title: "Pantallas a raya",
    description: "14 días seguidos dentro del límite de pantallas.",
    evaluate: (i) => {
      const h = i.habits.find((x) => x.auto_source === "screen_time") ?? null;
      return h && capped(best(i, h), 14, "días");
    },
  },
  {
    key: "proyecto_cumplido",
    title: "Proyecto cumplido",
    description: "Terminá un proyecto antes de su fecha límite.",
    evaluate: (i) =>
      flag(
        i.projects.some(
          (p) =>
            p.status === "done" &&
            p.completedOn !== null &&
            p.deadline !== null &&
            p.completedOn <= p.deadline,
        ),
      ),
  },
  {
    key: "bitacora",
    title: "Bitácora",
    description: "7 check-ins diarios seguidos.",
    evaluate: (i) =>
      capped(longestRun(i.checkinDates.filter((d) => d <= i.today)), 7, "días"),
  },
  {
    key: "me_conozco",
    title: "Me conozco",
    description: "Escribí 5 notas sobre qué disparó una recaída.",
    evaluate: (i) => capped(i.slipNotes, 5, "notas"),
  },
  {
    key: "nivel_5",
    title: "Echando raíces",
    description: "Llegá al nivel 5.",
    evaluate: (i) => capped(levelFor(i.xp).level, 5, "nivel"),
  },
  {
    key: "nivel_10",
    title: "En la cumbre",
    description: "Llegá al nivel 10.",
    evaluate: (i) => capped(levelFor(i.xp).level, 10, "nivel"),
  },
];

export function evaluateAchievements(
  input: AchievementInput,
): AchievementStatus[] {
  return ACHIEVEMENTS.map(({ evaluate, ...def }) => {
    const progress = evaluate(input);
    return {
      ...def,
      progress,
      earned: progress !== null && progress.current >= progress.target,
    };
  });
}
