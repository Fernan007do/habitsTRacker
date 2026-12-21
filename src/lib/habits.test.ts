import { describe, expect, it } from "vitest";
import {
  compareChronological,
  dayProgress,
  isDueOn,
  formatValue,
  isPausedOn,
  isPlannedOn,
  isSessionHabit,
  sessionStatus,
  valueStatus,
  isScheduledOn,
  periodProgress,
  quantityStatus,
  roundValue,
  todayState,
  type HabitLite,
  type LogLite,
} from "./habits";

const base: HabitLite = {
  id: "h",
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
};

const guitarra: HabitLite = {
  ...base,
  id: "guitarra",
  measure: "quantity",
  unit: "min",
  target_value: 20,
  minimum_value: 5,
};

const predicacion: HabitLite = {
  ...base,
  id: "pred",
  measure: "quantity",
  unit: "h",
  target_value: 13,
  target_period: "weekly",
};

const entrenamiento: HabitLite = { ...base, id: "entreno", target_value: 4, target_period: "weekly" };

describe("isScheduledOn", () => {
  it("nulo o vacío = todos los días", () => {
    expect(isScheduledOn({ scheduled_weekdays: null }, "2026-12-20")).toBe(true);
    expect(isScheduledOn({ scheduled_weekdays: [] }, "2026-12-20")).toBe(true);
  });
  it("respeta los días elegidos", () => {
    expect(isScheduledOn({ scheduled_weekdays: [1, 3, 5] }, "2026-12-21")).toBe(true); // lunes
    expect(isScheduledOn({ scheduled_weekdays: [1, 3, 5] }, "2026-12-20")).toBe(false); // domingo
  });
});

describe("isPausedOn", () => {
  const pauses = [
    { habit_id: null, start_date: "2027-03-01", end_date: "2027-03-07" },
    { habit_id: "guitarra", start_date: "2026-12-24", end_date: "2026-12-25" },
  ];
  it("una pausa global aplica a todos, con bordes inclusivos", () => {
    expect(isPausedOn("x", "2027-03-01", pauses)).toBe(true);
    expect(isPausedOn("x", "2027-03-07", pauses)).toBe(true);
    expect(isPausedOn("x", "2027-03-08", pauses)).toBe(false);
  });
  it("una pausa de un hábito no afecta a otros", () => {
    expect(isPausedOn("guitarra", "2026-12-24", pauses)).toBe(true);
    expect(isPausedOn("lectura", "2026-12-24", pauses)).toBe(false);
  });
});

describe("quantityStatus", () => {
  it("meta diaria con versión mínima", () => {
    expect(quantityStatus(guitarra, 0)).toBeNull();
    expect(quantityStatus(guitarra, 3)).toBe("missed");
    expect(quantityStatus(guitarra, 5)).toBe("minimum");
    expect(quantityStatus(guitarra, 20)).toBe("done");
    expect(quantityStatus(guitarra, 45)).toBe("done");
  });
  it("meta semanal: cualquier valor cuenta como hecho ese día", () => {
    expect(quantityStatus(predicacion, 0.25)).toBe("done");
    expect(quantityStatus(predicacion, 0)).toBeNull();
  });
});

describe("formatValue y roundValue", () => {
  it("suma de cuartos de hora sin errores de coma flotante", () => {
    expect(roundValue(0.1 + 0.2)).toBe(0.3);
    expect(formatValue(0.25 + 0.5 + 1, "h")).toBe("1 h 45 min");
    expect(formatValue(2, "h")).toBe("2 h");
    expect(formatValue(0.5, "h")).toBe("30 min");
    expect(formatValue(25, "min")).toBe("25 min");
    expect(formatValue(3, "veces")).toBe("3 veces");
  });
});

describe("periodProgress", () => {
  const logs: LogLite[] = [
    { habit_id: "pred", date: "2026-12-13", status: "done", value: 5 }, // semana anterior
    { habit_id: "pred", date: "2026-12-14", status: "done", value: 2.5 },
    { habit_id: "pred", date: "2026-12-16", status: "done", value: 1.25 },
    { habit_id: "entreno", date: "2026-12-14", status: "done", value: null },
    { habit_id: "entreno", date: "2026-12-15", status: "minimum", value: null },
    { habit_id: "entreno", date: "2026-12-17", status: "missed", value: null },
  ];
  it("suma horas solo de la semana actual (lunes a hoy)", () => {
    expect(periodProgress(predicacion, logs, "2026-12-20")).toEqual({ current: 3.75, target: 13 });
  });
  it("cuenta días cumplidos (la versión mínima cuenta)", () => {
    expect(periodProgress(entrenamiento, logs, "2026-12-20")).toEqual({ current: 2, target: 4 });
  });
  it("el lunes arranca de cero", () => {
    expect(periodProgress(entrenamiento, logs, "2026-12-21").current).toBe(0);
  });
});

describe("todayState y dayProgress", () => {
  const today = "2026-12-20";
  it("los diarios cuentan siempre; los semanales solo si se hicieron hoy", () => {
    const states = [
      todayState(base, { habit_id: "h", date: today, status: "done", value: null }, today, []),
      todayState(guitarra, undefined, today, []),
      todayState(entrenamiento, undefined, today, []),
      todayState(predicacion, { habit_id: "pred", date: today, status: "done", value: 1 }, today, []),
    ];
    expect(dayProgress(states)).toEqual({ done: 2, total: 3 });
  });

  it("negativos, automáticos, pausados y no programados no cuentan", () => {
    const states = [
      todayState({ ...base, id: "neg", kind: "negative" }, undefined, today, []),
      todayState({ ...base, id: "auto", auto_source: "screen_time" }, undefined, today, []),
      todayState({ ...base, id: "p" }, undefined, today, [
        { habit_id: "p", start_date: today, end_date: today },
      ]),
      todayState({ ...base, id: "lun", scheduled_weekdays: [1] }, undefined, today, []),
    ];
    expect(dayProgress(states)).toEqual({ done: 0, total: 0 });
  });

  it("la versión mínima cuenta como cumplido; missed no", () => {
    const a = todayState(guitarra, { habit_id: "guitarra", date: today, status: "minimum", value: 5 }, today, []);
    const b = todayState({ ...guitarra, id: "g2" }, { habit_id: "g2", date: today, status: "missed", value: 2 }, today, []);
    expect(dayProgress([a, b])).toEqual({ done: 1, total: 2 });
  });
});

describe("isDueOn y orden cronológico", () => {
  it("diarios y semanales con días fijos son obligatorios; los flexibles no", () => {
    expect(isDueOn(base, "2026-12-20")).toBe(true);
    expect(isDueOn(entrenamiento, "2026-12-20")).toBe(false);
    const reuniones = { ...entrenamiento, target_value: 2, scheduled_weekdays: [0, 4] };
    expect(isDueOn(reuniones, "2026-12-20")).toBe(true); // domingo
    expect(isDueOn(reuniones, "2026-12-21")).toBe(false); // lunes
  });

  it("un semanal con días fijos cuenta en el día aunque no esté hecho", () => {
    const reuniones = { ...entrenamiento, id: "r", scheduled_weekdays: [0] };
    expect(dayProgress([todayState(reuniones, undefined, "2026-12-20", [])])).toEqual({ done: 0, total: 1 });
  });

  it("ordena por hora, sin hora al final, y desempata por orden manual", () => {
    const list = [
      { id: "sin-hora-2", time_of_day: null, sort_order: 2 },
      { id: "noche", time_of_day: "22:30:00", sort_order: 1 },
      { id: "sin-hora-1", time_of_day: null, sort_order: 1 },
      { id: "mañana", time_of_day: "07:00:00", sort_order: 9 },
    ];
    expect(list.sort(compareChronological).map((h) => h.id)).toEqual([
      "mañana",
      "noche",
      "sin-hora-1",
      "sin-hora-2",
    ]);
  });
});

describe("planificados por el calendario", () => {
  const weeklyFlex = {
    id: "entreno",
    kind: "positive" as const,
    measure: "boolean" as const,
    unit: null,
    target_value: 4,
    target_period: "weekly" as const,
    scheduled_weekdays: null,
    minimum_value: null,
    daily_target: null,
    auto_source: null,
    time_of_day: null,
  };

  it("un flexible planificado hoy pasa a obligatorio y cuenta en el día", () => {
    const planned = { ...weeklyFlex, plannedDates: new Set(["2026-12-20"]) };
    expect(isDueOn(weeklyFlex, "2026-12-20")).toBe(false);
    expect(isDueOn(planned, "2026-12-20")).toBe(true);
    expect(isDueOn(planned, "2026-12-21")).toBe(false);
    expect(todayState(planned, undefined, "2026-12-20", [])).toMatchObject({ due: true, countsToday: true, doneToday: false });
  });

  it("planificado en un día fuera de sus días fijos igual cuenta", () => {
    const sundayOnly = { ...weeklyFlex, scheduled_weekdays: [1], plannedDates: new Set(["2026-12-20"]) };
    expect(todayState(sundayOnly, undefined, "2026-12-20", [])).toMatchObject({ scheduled: true, due: true });
  });

  it("los hábitos a evitar nunca quedan planificados", () => {
    const neg = { ...weeklyFlex, kind: "negative" as const, target_period: "daily" as const, plannedDates: new Set(["2026-12-20"]) };
    expect(isPlannedOn(neg, "2026-12-20")).toBe(false);
  });

  it("en pausa no cuenta aunque esté planificado", () => {
    const planned = { ...weeklyFlex, plannedDates: new Set(["2026-12-20"]) };
    const pause = [{ habit_id: null, start_date: "2026-12-18", end_date: "2026-12-22" }];
    expect(todayState(planned, undefined, "2026-12-20", pause).countsToday).toBe(false);
  });
});

describe("meta por sesión (daily_target)", () => {
  const estudio: HabitLite = {
    ...base,
    id: "estudio",
    target_period: "weekly",
    target_value: 1,
    daily_target: 40,
    minimum_value: 20,
  };

  it("solo aplica a sí/no semanales o mensuales con meta por sesión", () => {
    expect(isSessionHabit(estudio)).toBe(true);
    expect(isSessionHabit({ ...estudio, target_period: "daily" })).toBe(false);
    expect(isSessionHabit({ ...estudio, measure: "quantity" })).toBe(false);
    expect(isSessionHabit({ ...estudio, daily_target: null })).toBe(false);
  });

  it("límites: meta, mínimo y parcial", () => {
    expect(sessionStatus(estudio, 40)).toBe("done");
    expect(sessionStatus(estudio, 39)).toBe("minimum");
    expect(sessionStatus(estudio, 20)).toBe("minimum");
    expect(sessionStatus(estudio, 19)).toBe("partial");
    expect(sessionStatus(estudio, 0)).toBeNull();
  });

  it("sin mínimo, todo lo que no llega a la meta es parcial", () => {
    const noMin = { ...estudio, minimum_value: null };
    expect(sessionStatus(noMin, 39)).toBe("partial");
    expect(valueStatus(noMin, 45)).toBe("done");
  });

  it("una sesión parcial no suma a la meta de la semana; una mínima sí", () => {
    const logs = [
      { habit_id: "estudio", date: "2026-12-14", status: "partial" as const, value: 15 },
      { habit_id: "estudio", date: "2026-12-15", status: "partial" as const, value: 30 },
    ];
    expect(periodProgress(estudio, logs, "2026-12-20")).toEqual({ current: 0, target: 1 });
    const withMin = [...logs, { habit_id: "estudio", date: "2026-12-16", status: "minimum" as const, value: 25 }];
    expect(periodProgress(estudio, withMin, "2026-12-20")).toEqual({ current: 1, target: 1 });
  });

  it("hoy: una sesión parcial no marca el día como hecho", () => {
    const s = todayState(estudio, { habit_id: "estudio", date: "2026-12-20", status: "partial", value: 15 }, "2026-12-20", []);
    expect(s).toMatchObject({ doneToday: false, countsToday: false, value: 15 });
  });
});
