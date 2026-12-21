import { describe, expect, it } from "vitest";
import { pendingToday, reminderMessage } from "./reminder";

const h = (id: string, patch: object = {}) => ({
  id,
  name: id[0].toUpperCase() + id.slice(1),
  sort_order: 0,
  kind: "positive" as const,
  measure: "boolean" as const,
  unit: null,
  target_value: 1,
  target_period: "daily" as const,
  scheduled_weekdays: null,
  minimum_value: null,
  daily_target: null,
  auto_source: null,
  time_of_day: null,
  ...patch,
});
const today = "2026-12-20";

describe("pendingToday", () => {
  it("lo obligatorio sin hacer; lo hecho, salteado, flexible o en pausa no", () => {
    const habits = [
      h("lectura", { time_of_day: "07:00:00" }),
      h("guitarra", { time_of_day: "18:00:00" }),
      h("hecho"),
      h("salteado"),
      h("flexible", { target_period: "weekly", target_value: 4 }),
      h("pausado"),
      h("evitar", { kind: "negative" }),
    ];
    const logs = [
      { habit_id: "hecho", date: today, status: "done" as const, value: null },
      {
        habit_id: "salteado",
        date: today,
        status: "skipped" as const,
        value: null,
      },
    ];
    const pauses = [
      { habit_id: "pausado", start_date: today, end_date: today },
    ];
    expect(
      pendingToday(habits, logs, pauses, new Set(), today).map((x) => x.id),
    ).toEqual(["lectura", "guitarra"]);
  });

  it("un flexible planificado por el calendario sí se recuerda", () => {
    const flex = h("entrenamiento", {
      target_period: "weekly",
      target_value: 4,
    });
    expect(
      pendingToday([flex], [], [], new Set(["entrenamiento"]), today).map(
        (x) => x.id,
      ),
    ).toEqual(["entrenamiento"]);
  });
});

describe("reminderMessage", () => {
  it("sin nada pendiente y con check-in: no manda nada", () => {
    expect(reminderMessage([], true)).toBeNull();
  });
  it("arma la lista en castellano", () => {
    expect(reminderMessage(["Lectura"], true)).toEqual({
      title: "Te falta 1 hábito de hoy",
      body: "Lectura.",
    });
    expect(reminderMessage(["Lectura", "Guitarra", "Curso"], false)?.body).toBe(
      "Lectura, Guitarra y Curso. Y el check-in del día.",
    );
    expect(reminderMessage(["A", "B", "C", "D", "E"], true)?.body).toBe(
      "A, B y 3 más.",
    );
  });
  it("solo falta el check-in", () => {
    expect(reminderMessage([], false)?.title).toBe("¡Día completo! 🎉");
  });
});
