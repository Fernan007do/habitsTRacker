import { describe, expect, it } from "vitest";
import { addDays, eachDay } from "../dates";
import type { LogLite, PauseLite } from "../habits";
import { indexLogs, type StatsHabit } from "./core";
import {
  bestMonthHours,
  evaluateAchievements,
  fullMonthOfWeeklyGoal,
  longestRun,
  toHours,
  type AchievementHabit,
  type AchievementInput,
} from "./achievements";
import {
  buildInsights,
  recordInsights,
  sleepInsight,
  trendInsights,
  weekdayInsights,
  type InsightInput,
} from "./insights";
import { habitStreak } from "./streaks";

const base = (patch: Partial<AchievementHabit> = {}): AchievementHabit => ({
  id: "lectura",
  seed_key: "lectura",
  name: "Lectura",
  category_id: "c",
  sort_order: 0,
  kind: "positive",
  measure: "boolean",
  unit: null,
  target_value: 1,
  target_period: "daily",
  scheduled_weekdays: null,
  minimum_value: null,
  daily_target: null,
  auto_source: null,
  time_of_day: null,
  streak_mode: "strict",
  start: "2026-01-01",
  ...patch,
});

const done = (id: string, dates: string[]): LogLite[] =>
  dates.map((date) => ({ habit_id: id, date, status: "done", value: null }));
const qty = (id: string, entries: [string, number][]): LogLite[] =>
  entries.map(([date, value]) => ({
    habit_id: id,
    date,
    status: "done",
    value,
  }));

function input(
  habits: AchievementHabit[],
  logs: LogLite[],
  patch: Partial<AchievementInput> = {},
): AchievementInput {
  const today = patch.today ?? "2026-12-20";
  const index = indexLogs(logs);
  const pauses = patch.pauses ?? [];
  return {
    today,
    habits,
    index,
    pauses,
    streaks: new Map(
      habits.map((h) => [h.id, habitStreak(h, index, pauses, today)]),
    ),
    xp: 0,
    perfectWeeks: 0,
    projects: [],
    checkinDates: [],
    slipNotes: 0,
    ...patch,
  };
}

const status = (i: AchievementInput, key: string) =>
  evaluateAchievements(i).find((a) => a.key === key)!;

// ---------------------------------------------------------------------------
describe("logros", () => {
  it("sin datos: nada ganado y los que dependen de un hábito inexistente no aplican", () => {
    const all = evaluateAchievements(input([], []));
    expect(all.every((a) => !a.earned)).toBe(true);
    expect(all.find((a) => a.key === "primera_semana")!.progress).toBeNull();
    expect(all.find((a) => a.key === "me_conozco")!.progress).toEqual({
      current: 0,
      target: 5,
      unit: "notas",
    });
  });

  it("Primera semana: 7 días seguidos de lectura (6 no alcanzan)", () => {
    const h = base({ start: "2026-12-01" });
    const six = input(
      [h],
      done("lectura", eachDay("2026-12-10", "2026-12-15")),
    );
    expect(status(six, "primera_semana")).toMatchObject({
      earned: false,
      progress: { current: 6, target: 7 },
    });
    const seven = input(
      [h],
      done("lectura", eachDay("2026-12-10", "2026-12-16")),
    );
    expect(status(seven, "primera_semana").earned).toBe(true);
    expect(status(seven, "primer_paso").earned).toBe(true);
  });

  it("Día perfecto: necesita todos los obligatorios de un mismo día", () => {
    const a = base({ start: "2026-12-18" });
    const b = base({ id: "b", seed_key: null, name: "B", start: "2026-12-18" });
    expect(
      status(input([a, b], done("lectura", ["2026-12-18"])), "dia_perfecto")
        .earned,
    ).toBe(false);
    const both = [
      ...done("lectura", ["2026-12-19"]),
      ...done("b", ["2026-12-19"]),
    ];
    expect(status(input([a, b], both), "dia_perfecto").earned).toBe(true);
  });

  it("Sembrador: 50 h en un mismo mes, no sumando meses distintos", () => {
    const h = base({
      id: "pred",
      seed_key: "predicacion",
      measure: "quantity",
      unit: "h",
      target_value: 13,
      target_period: "weekly",
    });
    const split = qty("pred", [
      ["2026-11-15", 30],
      ["2026-12-05", 30],
    ]);
    expect(status(input([h], split), "sembrador")).toMatchObject({
      earned: false,
      progress: { current: 30 },
    });
    const month = qty("pred", [
      ["2026-12-01", 25],
      ["2026-12-15", 25],
    ]);
    expect(status(input([h], month), "sembrador").earned).toBe(true);
  });

  it("Melómano: convierte minutos a horas", () => {
    const g = base({
      id: "g",
      seed_key: "guitarra",
      measure: "quantity",
      unit: "min",
      target_value: 20,
    });
    expect(
      bestMonthHours(
        g,
        indexLogs(
          qty("g", [
            ["2026-12-01", 300],
            ["2026-12-02", 300],
          ]),
        ),
        "2026-12-20",
      ),
    ).toBe(10);
    expect(toHours(90, "min")).toBe(1.5);
    expect(toHours(3, "páginas")).toBeNull();
  });

  it("Constante: un mes entero con 4 entrenamientos por semana", () => {
    const h = base({
      id: "e",
      seed_key: "entrenamiento",
      target_value: 4,
      target_period: "weekly",
      start: "2026-10-01",
    });
    // Noviembre 2026: lunes 2, 9, 16, 23 y 30.
    const mondays = [
      "2026-11-02",
      "2026-11-09",
      "2026-11-16",
      "2026-11-23",
      "2026-11-30",
    ];
    const four = (m: string) => [0, 1, 2, 3].map((k) => addDays(m, k));
    const all = done("e", mondays.flatMap(four));
    expect(
      fullMonthOfWeeklyGoal(h, indexLogs(all), [], "2026-12-20").earned,
    ).toBe(true);

    const missingOne = done(
      "e",
      mondays.filter((m) => m !== "2026-11-16").flatMap(four),
    );
    expect(
      fullMonthOfWeeklyGoal(h, indexLogs(missingOne), [], "2026-12-20").earned,
    ).toBe(false);

    // Esa semana en pausa: no cuenta en contra.
    const pause: PauseLite[] = [
      { habit_id: "e", start_date: "2026-11-16", end_date: "2026-11-22" },
    ];
    expect(
      fullMonthOfWeeklyGoal(h, indexLogs(missingOne), pause, "2026-12-20")
        .earned,
    ).toBe(true);
  });

  it("Constante: el mes en curso todavía no puede estar completo", () => {
    const h = base({
      id: "e",
      seed_key: "entrenamiento",
      target_value: 4,
      target_period: "weekly",
      start: "2026-12-01",
    });
    const logs = done("e", [
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
      "2026-12-14",
      "2026-12-15",
      "2026-12-16",
      "2026-12-17",
    ]);
    const r = fullMonthOfWeeklyGoal(h, indexLogs(logs), [], "2026-12-20");
    expect(r.earned).toBe(false);
    expect(r.thisMonth).toEqual({ met: 2, weeks: 4 });
  });

  it("Proyecto cumplido: solo si se terminó antes o el día de la fecha límite", () => {
    const late = input([], [], {
      projects: [
        { status: "done", deadline: "2026-12-10", completedOn: "2026-12-11" },
      ],
    });
    expect(status(late, "proyecto_cumplido").earned).toBe(false);
    const onTime = input([], [], {
      projects: [
        { status: "done", deadline: "2026-12-10", completedOn: "2026-12-10" },
      ],
    });
    expect(status(onTime, "proyecto_cumplido").earned).toBe(true);
  });

  it("Bitácora: 7 check-ins seguidos, cruzando de febrero a marzo en año bisiesto", () => {
    expect(longestRun(eachDay("2028-02-25", "2028-03-02"))).toBe(7);
    expect(longestRun(["2026-12-01", "2026-12-03", "2026-12-04"])).toBe(2);
    expect(longestRun([])).toBe(0);
  });

  it("Limpio 30 ignora las pantallas (tienen su propio logro)", () => {
    const screen = base({
      id: "p",
      seed_key: "pantallas",
      kind: "negative",
      auto_source: "screen_time",
      start: "2026-11-01",
    });
    const i = input([screen], []);
    expect(status(i, "limpio_30").progress).toBeNull();
    expect(status(i, "pantallas_a_raya").progress).toMatchObject({
      current: 0,
      target: 14,
    });
  });

  it("niveles: usa el XP", () => {
    expect(status(input([], [], { xp: 2800 }), "nivel_5").earned).toBe(true);
    expect(status(input([], [], { xp: 2799 }), "nivel_5").earned).toBe(false);
  });
});

// ---------------------------------------------------------------------------
const today = "2026-12-20"; // domingo

function insightInput(
  habits: StatsHabit[],
  logs: LogLite[],
  patch: Partial<InsightInput> = {},
): InsightInput {
  const index = indexLogs(logs);
  return {
    today,
    habits,
    index,
    pauses: [],
    streaks: new Map(
      habits.map((h) => [h.id, habitStreak(h, index, [], today)]),
    ),
    sleep: new Map(),
    screen: new Map(),
    screenLimit: null,
    ...patch,
  };
}

describe("insights", () => {
  it("peor día: los jueves fallan, el resto se cumple", () => {
    const rates = new Map<string, number>();
    for (const d of eachDay("2026-10-26", "2026-12-19"))
      rates.set(d, new Date(`${d}T00:00:00Z`).getUTCDay() === 4 ? 0 : 1);
    const [worst] = weekdayInsights(rates);
    expect(worst.text).toMatch(
      /^Tu peor día es el jueves: cumplís 0% contra 85% en promedio\.$/,
    );
  });

  it("peor día: sin diferencias claras no dice nada", () => {
    const rates = new Map(
      eachDay("2026-11-01", "2026-12-19").map((d) => [d, 0.8] as const),
    );
    expect(weekdayInsights(rates)).toEqual([]);
  });

  it("sueño: compara días con menos de 7 h contra el resto", () => {
    const days = eachDay("2026-12-01", "2026-12-10");
    const rates = new Map(days.map((d, k) => [d, k < 5 ? 0.6 : 0.8] as const));
    const sleep = new Map(days.map((d, k) => [d, k < 5 ? 6 : 8] as const));
    expect(sleepInsight(rates, sleep)?.text).toBe(
      "Cuando dormís menos de 7 h cumplís un 25% menos (60% contra 80%).",
    );
  });

  it("sueño: con pocos días de datos no concluye", () => {
    const rates = new Map([
      ["2026-12-01", 0.2],
      ["2026-12-02", 0.9],
    ]);
    expect(
      sleepInsight(
        rates,
        new Map([
          ["2026-12-01", 5],
          ["2026-12-02", 8],
        ]),
      ),
    ).toBeNull();
  });

  it("tendencia: 3 semanas seguidas subiendo en guitarra", () => {
    const g = base({
      id: "g",
      name: "Guitarra",
      measure: "quantity",
      unit: "min",
      target_value: 20,
      start: "2026-10-01",
    });
    // Semanas cerradas que terminan el domingo 13/12: lunes 16/11, 23/11, 30/11 y 7/12.
    const logs = qty("g", [
      ["2026-11-09", 70],
      ["2026-11-16", 60],
      ["2026-11-23", 80],
      ["2026-11-30", 100],
      ["2026-12-07", 120],
      ["2026-12-14", 10],
    ]);
    const [t] = trendInsights(insightInput([g], logs));
    expect(t.text).toBe("Llevás 3 semanas seguidas subiendo en guitarra.");
  });

  it("récord: te falta poco para igualarlo", () => {
    const h = base({ start: "2026-11-01" });
    const logs = done("lectura", [
      ...eachDay("2026-11-01", "2026-11-10"),
      ...eachDay("2026-12-12", "2026-12-19"),
    ]);
    const [r] = recordInsights(insightInput([h], logs));
    expect(r.text).toBe(
      "Te faltan 2 días para igualar tu récord en lectura (10).",
    );
  });

  it("buildInsights: sin historial no inventa nada", () => {
    expect(buildInsights(insightInput([base({ start: today })], []))).toEqual(
      [],
    );
  });
});
