import { describe, expect, it } from "vitest";
import { addDays, eachDay, todayInTz } from "../dates";
import type { LogLite, PauseLite } from "../habits";
import type { LogStatus } from "../supabase/types";
import { dayScore, indexLogs, type StatsHabit } from "./core";
import { completionRate, monthOverMonth, monthRanges } from "./compare";
import { heatLevel, monthlyTotals, weekGoals } from "./series";
import { habitStreak, runStreak } from "./streaks";
import { computeXp, levelFor, perfectWeeks, streakMultiplier } from "./xp";

// ---------------------------------------------------------------------------
// Ayudas
// ---------------------------------------------------------------------------
const daily = (patch: Partial<StatsHabit> = {}): StatsHabit => ({
  id: "lectura",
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

const weekly = (patch: Partial<StatsHabit> = {}) =>
  daily({ id: "entreno", name: "Entrenamiento", target_value: 4, target_period: "weekly", ...patch });

const negative = (patch: Partial<StatsHabit> = {}) =>
  daily({ id: "neg", name: "Evitar", kind: "negative", target_value: 0, ...patch });

/** Logs "done" para cada fecha. */
const doneOn = (habitId: string, dates: string[], status: LogStatus = "done"): LogLite[] =>
  dates.map((date) => ({ habit_id: habitId, date, status, value: null }));

const noPauses: PauseLite[] = [];

// ---------------------------------------------------------------------------
describe("runStreak", () => {
  const steps = (s: string) =>
    [...s].map((c, i) => ({
      key: `k${i}`,
      step: (c === "x" ? "hit" : c === "-" ? "miss" : "neutral") as "hit" | "miss" | "neutral",
    }));

  it("estricta: una falla corta", () => {
    expect(runStreak(steps("xxx-xx"), "strict")).toMatchObject({ current: 2, best: 3 });
  });

  it("nunca dos seguidas: tolera una falla aislada, no dos", () => {
    expect(runStreak(steps("xxx-xx"), "never_miss_twice")).toMatchObject({ current: 5, best: 5 });
    expect(runStreak(steps("xxx--xx"), "never_miss_twice")).toMatchObject({ current: 2, best: 3 });
    expect(runStreak(steps("x-x-x-x"), "never_miss_twice")).toMatchObject({ current: 4 });
  });

  it("una falla aislada al final no corta la racha actual (nunca dos seguidas)", () => {
    expect(runStreak(steps("xxxx-"), "never_miss_twice").current).toBe(4);
    expect(runStreak(steps("xxxx-"), "strict").current).toBe(0);
  });

  it("los neutros no suman ni cortan", () => {
    expect(runStreak(steps("xx..x"), "strict")).toMatchObject({ current: 3, best: 3 });
    expect(runStreak(steps("x-.-x"), "never_miss_twice")).toMatchObject({ current: 1, best: 1 });
  });
});

// ---------------------------------------------------------------------------
describe("racha de hábitos diarios", () => {
  const today = "2026-12-20";

  it("hoy sin hacer no corta: cuenta hasta ayer", () => {
    const h = daily({ start: "2026-12-15" });
    const index = indexLogs(doneOn("lectura", eachDay("2026-12-15", "2026-12-19")));
    expect(habitStreak(h, index, noPauses, today)).toMatchObject({ current: 5, best: 5, unit: "días" });
  });

  it("un día sin hacer en el pasado corta (estricta)", () => {
    const h = daily({ start: "2026-12-10" });
    const dates = eachDay("2026-12-10", "2026-12-20").filter((d) => d !== "2026-12-14");
    const r = habitStreak(h, indexLogs(doneOn("lectura", dates)), noPauses, today);
    expect(r).toMatchObject({ current: 6, best: 6 });
  });

  it("la versión mínima cuenta para la racha", () => {
    const h = daily({ start: "2026-12-18" });
    const logs = [
      ...doneOn("lectura", ["2026-12-18", "2026-12-20"]),
      ...doneOn("lectura", ["2026-12-19"], "minimum"),
    ];
    expect(habitStreak(h, indexLogs(logs), noPauses, today).current).toBe(3);
  });

  it("los días en pausa no cortan la racha", () => {
    const h = daily({ start: "2026-12-01" });
    const pauses = [{ habit_id: null, start_date: "2026-12-05", end_date: "2026-12-10" }];
    const dates = eachDay("2026-12-01", "2026-12-20").filter((d) => d < "2026-12-05" || d > "2026-12-10");
    const r = habitStreak(h, indexLogs(doneOn("lectura", dates)), pauses, today);
    expect(r.current).toBe(14); // 4 antes + 10 después
  });

  it("los días que no tocan no cortan", () => {
    // Solo lunes, miércoles y viernes
    const h = daily({ start: "2026-12-07", scheduled_weekdays: [1, 3, 5] });
    const dates = ["2026-12-07", "2026-12-09", "2026-12-11", "2026-12-14", "2026-12-16", "2026-12-18"];
    expect(habitStreak(h, indexLogs(doneOn("lectura", dates)), noPauses, today).current).toBe(6);
  });

  it("cruza el cambio de año y el 29 de febrero", () => {
    const h = daily({ start: "2027-12-25" });
    const dates = eachDay("2027-12-25", "2028-03-02");
    const r = habitStreak(h, indexLogs(doneOn("lectura", dates)), noPauses, "2028-03-02");
    expect(r.current).toBe(dates.length);
    expect(dates).toContain("2028-02-29");
  });

  it("el 'hoy' depende de la zona horaria: a las 23:30 en BA todavía no cortó", () => {
    const h = daily({ start: "2026-12-15" });
    const index = indexLogs(doneOn("lectura", eachDay("2026-12-15", "2026-12-19")));
    const instant = new Date("2026-12-21T02:30:00Z");
    const enBA = todayInTz("America/Argentina/Buenos_Aires", instant); // 20/12
    const enUTC = todayInTz("UTC", instant); // 21/12: el 20 ya se cuenta como fallado
    expect(habitStreak(h, index, noPauses, enBA).current).toBe(5);
    expect(habitStreak(h, index, noPauses, enUTC).current).toBe(0);
  });
});

// ---------------------------------------------------------------------------
describe("racha de metas semanales", () => {
  // Semanas (lunes): 23/11, 30/11, 7/12, 14/12; la actual es la del 14/12 (hoy 20/12 domingo).
  const weekDays = (monday: string, n: number) => eachDay(monday, addDays(monday, n - 1));

  it("cuenta semanas que cumplieron la meta; la semana en curso no corta", () => {
    const h = weekly({ start: "2026-11-23" });
    const logs = doneOn("entreno", [
      ...weekDays("2026-11-23", 4),
      ...weekDays("2026-11-30", 5),
      ...weekDays("2026-12-07", 4),
      ...weekDays("2026-12-14", 2), // en curso, todavía 2/4
    ]);
    expect(habitStreak(h, indexLogs(logs), noPauses, "2026-12-17")).toMatchObject({
      current: 3,
      best: 3,
      unit: "semanas",
    });
  });

  it("una semana sin cumplir corta", () => {
    const h = weekly({ start: "2026-11-23" });
    const logs = doneOn("entreno", [
      ...weekDays("2026-11-23", 4),
      ...weekDays("2026-11-30", 3), // 3/4
      ...weekDays("2026-12-07", 4),
    ]);
    expect(habitStreak(h, indexLogs(logs), noPauses, "2026-12-15")).toMatchObject({ current: 1, best: 1 });
  });

  it("una semana con pausa no corta", () => {
    const h = weekly({ start: "2026-11-23" });
    const pauses = [{ habit_id: "entreno", start_date: "2026-12-01", end_date: "2026-12-03" }];
    const logs = doneOn("entreno", [...weekDays("2026-11-23", 4), ...weekDays("2026-12-07", 4)]);
    expect(habitStreak(h, indexLogs(logs), pauses, "2026-12-15").current).toBe(2);
  });

  it("la semana en que arrancó el hábito (incompleta) no corta", () => {
    const h = weekly({ start: "2026-12-10" }); // jueves
    const logs = doneOn("entreno", [...weekDays("2026-12-10", 2), ...weekDays("2026-12-14", 4)]);
    expect(habitStreak(h, indexLogs(logs), noPauses, "2026-12-20").current).toBe(1);
  });

  it("cantidad semanal: suma horas (13 h de predicación)", () => {
    const h = weekly({ id: "pred", measure: "quantity", unit: "h", target_value: 13, start: "2026-12-07" });
    const logs: LogLite[] = [
      { habit_id: "pred", date: "2026-12-08", status: "done", value: 6 },
      { habit_id: "pred", date: "2026-12-12", status: "done", value: 7.5 },
    ];
    expect(habitStreak(h, indexLogs(logs), noPauses, "2026-12-15").current).toBe(1);
  });

  it("metas mensuales cruzan bien el cambio de mes", () => {
    const h = weekly({ id: "m", target_period: "monthly", target_value: 2, start: "2026-10-01" });
    const logs = doneOn("m", ["2026-10-05", "2026-10-31", "2026-11-01", "2026-11-30"]);
    expect(habitStreak(h, indexLogs(logs), noPauses, "2026-12-03")).toMatchObject({
      current: 2,
      unit: "meses",
    });
  });
});

// ---------------------------------------------------------------------------
describe("días limpio (hábitos a evitar)", () => {
  it("cuenta desde la última vez que pasó, incluyendo hoy", () => {
    const h = negative({ start: "2026-12-01" });
    const logs = doneOn("neg", ["2026-12-05", "2026-12-12"], "occurred");
    expect(habitStreak(h, indexLogs(logs), noPauses, "2026-12-20")).toMatchObject({
      current: 8, // 13 al 20
      best: 8,
    });
  });

  it("si pasó hoy, está en 0", () => {
    const h = negative({ start: "2026-12-01" });
    const logs = doneOn("neg", ["2026-12-20"], "occurred");
    expect(habitStreak(h, indexLogs(logs), noPauses, "2026-12-20")).toMatchObject({ current: 0, best: 19 });
  });

  it("pantallas (automático): los días sin datos no cuentan ni cortan", () => {
    const h = negative({ id: "pant", auto_source: "screen_time", start: "2026-12-15" });
    const logs: LogLite[] = [
      { habit_id: "pant", date: "2026-12-15", status: "done", value: 40 },
      { habit_id: "pant", date: "2026-12-16", status: "occurred", value: 200 },
      { habit_id: "pant", date: "2026-12-18", status: "done", value: 30 },
      { habit_id: "pant", date: "2026-12-20", status: "done", value: 20 },
    ];
    expect(habitStreak(h, indexLogs(logs), noPauses, "2026-12-20")).toMatchObject({ current: 2, best: 2 });
  });

  it("siempre es estricto aunque el hábito diga 'nunca dos seguidas'", () => {
    const h = negative({ start: "2026-12-15", streak_mode: "never_miss_twice" });
    const logs = doneOn("neg", ["2026-12-18"], "occurred");
    expect(habitStreak(h, indexLogs(logs), noPauses, "2026-12-20").current).toBe(2);
  });
});

// ---------------------------------------------------------------------------
describe("este mes contra el mes pasado", () => {
  it("compara hasta el mismo día del mes", () => {
    expect(monthRanges("2027-01-15")).toEqual({
      current: { from: "2027-01-01", to: "2027-01-15" },
      previous: { from: "2026-12-01", to: "2026-12-15" },
    });
  });

  it("si el mes pasado es más corto, llega hasta su último día (bisiesto incluido)", () => {
    expect(monthRanges("2027-03-31").previous).toEqual({ from: "2027-02-01", to: "2027-02-28" });
    expect(monthRanges("2028-03-30").previous).toEqual({ from: "2028-02-01", to: "2028-02-29" });
  });

  it("porcentaje diario y diferencia en puntos; hoy sin hacer no baja el número", () => {
    const h = daily({ start: "2026-11-01" });
    // Noviembre 1–10: 5 de 10. Diciembre 1–9: 9 de 9, y hoy (10) pendiente.
    const logs = doneOn("lectura", [
      ...eachDay("2026-11-01", "2026-11-05"),
      ...eachDay("2026-12-01", "2026-12-09"),
    ]);
    expect(monthOverMonth(h, indexLogs(logs), noPauses, "2026-12-10")).toEqual({
      current: 1,
      previous: 0.5,
      deltaPoints: 50,
    });
  });

  it("sin datos el mes pasado (hábito nuevo) → null, sin flecha", () => {
    const h = daily({ start: "2026-12-05" });
    const r = monthOverMonth(h, indexLogs(doneOn("lectura", ["2026-12-05"])), noPauses, "2026-12-10");
    expect(r.previous).toBeNull();
    expect(r.deltaPoints).toBeNull();
  });

  it("metas semanales: proporcional a los días, con tope de 100%", () => {
    const h = weekly({ start: "2026-11-01" });
    // 14 días → se esperan 8 entrenamientos.
    const logs = doneOn("entreno", eachDay("2026-12-01", "2026-12-04"));
    expect(completionRate(h, indexLogs(logs), noPauses, "2026-12-01", "2026-12-14", "2026-12-14")).toBe(0.5);
    const many = doneOn("entreno", eachDay("2026-12-01", "2026-12-14"));
    expect(completionRate(h, indexLogs(many), noPauses, "2026-12-01", "2026-12-14", "2026-12-14")).toBe(1);
  });

  it("las pausas no cuentan en el porcentaje", () => {
    const h = daily({ start: "2026-12-01" });
    const pauses = [{ habit_id: null, start_date: "2026-12-06", end_date: "2026-12-10" }];
    const logs = doneOn("lectura", eachDay("2026-12-01", "2026-12-05"));
    expect(completionRate(h, indexLogs(logs), pauses, "2026-12-01", "2026-12-10", "2026-12-11")).toBe(1);
  });
});

// ---------------------------------------------------------------------------
describe("puntaje del día, mapa de calor y metas", () => {
  const today = "2026-12-20";
  const habits = [daily({ start: "2026-12-01" }), weekly({ start: "2026-12-01" })];

  it("diarios cuentan siempre; flexibles solo si se hicieron", () => {
    const index = indexLogs([...doneOn("lectura", ["2026-12-19"]), ...doneOn("entreno", ["2026-12-19"])]);
    expect(dayScore(habits, index, noPauses, "2026-12-19", today)).toEqual({ done: 2, total: 2 });
    expect(dayScore(habits, index, noPauses, "2026-12-18", today)).toEqual({ done: 0, total: 1 });
    expect(dayScore(habits, index, noPauses, "2026-11-30", today)).toEqual({ done: 0, total: 0 });
  });

  it("un semanal con día fijo cuenta ese día aunque no se haya hecho", () => {
    const reuniones = weekly({ id: "reu", target_value: 2, scheduled_weekdays: [0, 4], start: "2026-12-01" });
    expect(dayScore([reuniones], indexLogs([]), noPauses, "2026-12-20", today)).toEqual({ done: 0, total: 1 });
    expect(dayScore([reuniones], indexLogs([]), noPauses, "2026-12-19", today)).toEqual({ done: 0, total: 0 });
  });

  it("niveles de intensidad", () => {
    expect([null, 0, 0.2, 0.5, 0.8, 1].map(heatLevel)).toEqual([0, 0, 1, 2, 3, 4]);
  });

  it("metas de la semana: semanales con su meta, diarios x/7", () => {
    const index = indexLogs([
      ...doneOn("lectura", eachDay("2026-12-14", "2026-12-20")),
      ...doneOn("entreno", ["2026-12-15", "2026-12-17"]),
    ]);
    const goals = weekGoals(habits, index, noPauses, today);
    expect(goals.map((g) => [g.name, g.current, g.target])).toEqual([
      ["Lectura", 7, 7],
      ["Entrenamiento", 2, 4],
    ]);
  });

  it("horas por mes de predicación", () => {
    const pred = weekly({ id: "pred", measure: "quantity", unit: "h", target_value: 13 });
    const logs: LogLite[] = [
      { habit_id: "pred", date: "2026-11-30", status: "done", value: 2.5 },
      { habit_id: "pred", date: "2026-12-01", status: "done", value: 1.25 },
      { habit_id: "pred", date: "2026-12-20", status: "done", value: 3 },
    ];
    const totals = monthlyTotals(pred, indexLogs(logs), today, 3);
    expect(totals.map((t) => [t.month, t.value])).toEqual([
      ["2026-10-01", 0],
      ["2026-11-01", 2.5],
      ["2026-12-01", 4.25],
    ]);
  });
});

// ---------------------------------------------------------------------------
describe("XP y niveles", () => {
  it("multiplicador por racha", () => {
    expect([1, 6, 7, 29, 30].map(streakMultiplier)).toEqual([1, 1, 1.5, 1.5, 2]);
  });

  it("10 por hábito, la mínima la mitad, ×1.5 desde el día 7 de racha", () => {
    const h = daily({ start: "2026-12-01" });
    const logs = [
      ...doneOn("lectura", eachDay("2026-12-01", "2026-12-07")), // 6×10 + 1×15
      ...doneOn("lectura", ["2026-12-08"], "minimum"), // 5 × 1.5
    ];
    const index = indexLogs(logs);
    const streaks = new Map([[h.id, habitStreak(h, index, noPauses, "2026-12-08")]]);
    // + 100 porque la semana del 30/11 al 6/12 quedó perfecta (el 30/11 es anterior al hábito).
    expect(computeXp([h], index, noPauses, streaks, "2026-12-08")).toBe(Math.round(60 + 15 + 7.5 + 100));
  });

  it("bonus por semana perfecta", () => {
    const h = daily({ start: "2026-12-07" });
    const index = indexLogs(doneOn("lectura", eachDay("2026-12-07", "2026-12-13")));
    expect(perfectWeeks([h], index, noPauses, "2026-12-15")).toBe(1);
    const broken = indexLogs(doneOn("lectura", eachDay("2026-12-07", "2026-12-12")));
    expect(perfectWeeks([h], broken, noPauses, "2026-12-15")).toBe(0);
  });

  it("niveles con nombre y avance al siguiente", () => {
    expect(levelFor(0)).toMatchObject({ level: 1, name: "Semilla", progress: 0 });
    expect(levelFor(550)).toMatchObject({ level: 2, name: "Brote", nextMin: 800, progress: 0.5 });
    expect(levelFor(1_000_000)).toMatchObject({ name: "Leyenda", nextMin: null, progress: 1 });
  });
});

describe("planificados en el puntaje del día", () => {
  it("un semanal planificado y sin hacer baja el día; la racha semanal no se corta por eso", () => {
    const plannedWeekly = weekly({ start: "2026-12-01", plannedDates: new Set(["2026-12-16"]) });
    const index = indexLogs([]);
    expect(dayScore([plannedWeekly], index, noPauses, "2026-12-16", "2026-12-20")).toEqual({ done: 0, total: 1 });
    expect(dayScore([plannedWeekly], index, noPauses, "2026-12-17", "2026-12-20")).toEqual({ done: 0, total: 0 });
  });
});
