import { describe, expect, it } from "vitest";
import { describeTarget, emptyHabitForm, formToPayload, type HabitFormValues } from "./habit-form";

const form = (patch: Partial<HabitFormValues>): HabitFormValues => ({
  ...emptyHabitForm("cat"),
  name: "Guitarra",
  ...patch,
});

describe("formToPayload", () => {
  it("exige nombre y categoría", () => {
    expect(formToPayload(form({ name: "  " }))).toMatchObject({ ok: false });
    expect(formToPayload(form({ category_id: "" }))).toMatchObject({ ok: false });
  });

  it("cantidad diaria con mínimo, acepta coma decimal", () => {
    const r = formToPayload(
      form({ measure: "quantity", unit: "min", target_value: "20", minimum_value: "5" }),
    );
    expect(r).toEqual({
      ok: true,
      data: expect.objectContaining({ measure: "quantity", unit: "min", target_value: 20, minimum_value: 5 }),
    });
    const h = formToPayload(form({ measure: "quantity", unit: "h", target_value: "1,5", target_period: "weekly" }));
    expect(h.ok && h.data.target_value).toBe(1.5);
  });

  it("rechaza mínimo mayor que la meta y metas inválidas", () => {
    expect(formToPayload(form({ measure: "quantity", target_value: "5", minimum_value: "10" }))).toMatchObject({ ok: false });
    expect(formToPayload(form({ target_value: "0" }))).toMatchObject({ ok: false });
    expect(formToPayload(form({ target_value: "abc" }))).toMatchObject({ ok: false });
    expect(formToPayload(form({ target_value: "3", target_period: "daily" }))).toMatchObject({ ok: false });
  });

  it("todos los días o ninguno marcado = null", () => {
    const all = formToPayload(form({ scheduled_weekdays: [0, 1, 2, 3, 4, 5, 6] }));
    expect(all.ok && all.data.scheduled_weekdays).toBeNull();
    const some = formToPayload(form({ scheduled_weekdays: [5, 1, 3, 1] }));
    expect(some.ok && some.data.scheduled_weekdays).toEqual([1, 3, 5]);
  });

  it("los negativos se normalizan (sí/no, meta 0, sin unidad)", () => {
    const r = formToPayload(form({ kind: "negative", measure: "quantity", unit: "h", target_value: "9" }));
    expect(r).toEqual({
      ok: true,
      data: expect.objectContaining({ kind: "negative", measure: "boolean", unit: null, target_value: 0 }),
    });
  });

  it("palabras clave separadas por coma, sin vacíos", () => {
    const r = formToPayload(form({ calendar_keywords: "predicación, Salida,, revisitas " }));
    expect(r.ok && r.data.calendar_keywords).toEqual(["predicación", "Salida", "revisitas"]);
  });
});

describe("hora sugerida", () => {
  it("vacía = null, válida se guarda, inválida se rechaza", () => {
    const empty = formToPayload(form({ time_of_day: "" }));
    expect(empty.ok && empty.data.time_of_day).toBeNull();
    const ok = formToPayload(form({ time_of_day: "07:30" }));
    expect(ok.ok && ok.data.time_of_day).toBe("07:30");
    expect(formToPayload(form({ time_of_day: "25:00" }))).toMatchObject({ ok: false });
  });
});

describe("describeTarget", () => {
  it("describe metas en castellano", () => {
    const base = { kind: "positive" as const, minimum_value: null, unit: null };
    expect(describeTarget({ ...base, measure: "boolean", target_value: 1, target_period: "daily" })).toBe("Todos los días");
    expect(describeTarget({ ...base, measure: "boolean", target_value: 4, target_period: "weekly" })).toBe("4 por semana");
    expect(describeTarget({ ...base, measure: "quantity", unit: "h", target_value: 13, target_period: "weekly" })).toBe("13 h por semana");
    expect(describeTarget({ ...base, measure: "quantity", unit: "min", target_value: 20, target_period: "daily", minimum_value: 5 })).toBe("20 min por día · mín. 5");
  });
});

describe("meta por sesión", () => {
  const weeklyForm = (patch: Partial<HabitFormValues> = {}): HabitFormValues => ({
    ...emptyHabitForm("cat"),
    name: "Estudio personal",
    target_period: "weekly",
    target_value: "1",
    ...patch,
  });

  it("guarda meta y mínimo por sesión en un sí/no semanal", () => {
    const r = formToPayload(weeklyForm({ daily_target: "40", minimum_value: "20" }));
    expect(r).toMatchObject({ ok: true, data: { measure: "boolean", daily_target: 40, minimum_value: 20 } });
  });

  it("sin meta por sesión, el mínimo de un sí/no se ignora", () => {
    const r = formToPayload(weeklyForm({ daily_target: "", minimum_value: "20" }));
    expect(r).toMatchObject({ ok: true, data: { daily_target: null, minimum_value: null } });
  });

  it("en un hábito diario no aplica", () => {
    const r = formToPayload(weeklyForm({ target_period: "daily", daily_target: "40" }));
    expect(r).toMatchObject({ ok: true, data: { daily_target: null } });
  });

  it("valida: mínimo mayor que la meta, o meta 0", () => {
    expect(formToPayload(weeklyForm({ daily_target: "20", minimum_value: "30" }))).toMatchObject({ ok: false });
    expect(formToPayload(weeklyForm({ daily_target: "0" }))).toMatchObject({ ok: false });
  });

  it("describe la meta", () => {
    const h = { kind: "positive" as const, measure: "boolean" as const, unit: null, target_value: 1, target_period: "weekly" as const };
    expect(describeTarget({ ...h, minimum_value: 20, daily_target: 40 })).toBe("1 por semana · 40 min por sesión, mín. 20");
    expect(describeTarget({ ...h, minimum_value: null, daily_target: null })).toBe("1 por semana");
  });
});
