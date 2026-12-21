/** Formulario de hábito ⇄ fila de la base. Puro y testeable. */
import type { Database, Habit } from "./supabase/types";

export type HabitFormValues = {
  name: string;
  category_id: string;
  icon: string;
  kind: Habit["kind"];
  measure: Habit["measure"];
  unit: string;
  target_value: string;
  target_period: Habit["target_period"];
  minimum_value: string;
  /** Meta por sesión en minutos (sí/no semanal o mensual). Vacío = sin meta por sesión. */
  daily_target: string;
  scheduled_weekdays: number[]; // vacío = todos los días
  streak_mode: Habit["streak_mode"];
  calendar_keywords: string;
  time_of_day: string; // "HH:MM" o vacío
};

export type HabitPayload = Pick<
  Database["public"]["Tables"]["habits"]["Insert"],
  | "name"
  | "category_id"
  | "icon"
  | "kind"
  | "measure"
  | "unit"
  | "target_value"
  | "target_period"
  | "minimum_value"
  | "daily_target"
  | "scheduled_weekdays"
  | "streak_mode"
  | "calendar_keywords"
  | "time_of_day"
>;

export function emptyHabitForm(categoryId = ""): HabitFormValues {
  return {
    name: "",
    category_id: categoryId,
    icon: "star",
    kind: "positive",
    measure: "boolean",
    unit: "min",
    target_value: "1",
    target_period: "daily",
    minimum_value: "",
    daily_target: "",
    scheduled_weekdays: [],
    streak_mode: "strict",
    calendar_keywords: "",
    time_of_day: "",
  };
}

export function habitToForm(h: Habit): HabitFormValues {
  return {
    name: h.name,
    category_id: h.category_id,
    icon: h.icon ?? "star",
    kind: h.kind,
    measure: h.measure,
    unit: h.unit ?? "min",
    target_value: h.target_value?.toString() ?? "",
    target_period: h.target_period,
    minimum_value: h.minimum_value?.toString() ?? "",
    daily_target: h.daily_target?.toString() ?? "",
    scheduled_weekdays: h.scheduled_weekdays ?? [],
    streak_mode: h.streak_mode,
    calendar_keywords: h.calendar_keywords.join(", "),
    time_of_day: h.time_of_day?.slice(0, 5) ?? "",
  };
}

function parseNumber(raw: string): number | null | "invalid" {
  const s = raw.trim().replace(",", ".");
  if (s === "") return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : "invalid";
}

export function formToPayload(
  v: HabitFormValues,
): { ok: true; data: HabitPayload } | { ok: false; error: string } {
  const name = v.name.trim();
  if (!name) return { ok: false, error: "Poné un nombre." };
  if (!v.category_id) return { ok: false, error: "Elegí una categoría." };

  const keywords = v.calendar_keywords
    .split(",")
    .map((k) => k.trim())
    .filter(Boolean);
  const time = v.time_of_day.trim();
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    return { ok: false, error: "La hora tiene que tener el formato HH:MM." };
  }
  const time_of_day = time || null;
  const weekdays =
    v.scheduled_weekdays.length === 0 || v.scheduled_weekdays.length === 7
      ? null
      : [...new Set(v.scheduled_weekdays)].sort((a, b) => a - b);

  if (v.kind === "negative") {
    return {
      ok: true,
      data: {
        name,
        category_id: v.category_id,
        icon: v.icon,
        kind: "negative",
        measure: "boolean",
        unit: null,
        target_value: 0,
        target_period: "daily",
        minimum_value: null,
        daily_target: null,
        scheduled_weekdays: weekdays,
        streak_mode: "strict",
        calendar_keywords: keywords,
        time_of_day,
      },
    };
  }

  const target = parseNumber(v.target_value);
  if (target === "invalid" || target === null || target <= 0) {
    return { ok: false, error: "La meta tiene que ser un número mayor a 0." };
  }
  const minimum = parseNumber(v.minimum_value);
  if (minimum === "invalid") return { ok: false, error: "La versión mínima tiene que ser un número." };
  if (minimum !== null && v.measure === "quantity" && minimum > target) {
    return { ok: false, error: "La versión mínima no puede ser mayor que la meta." };
  }
  if (v.measure === "boolean" && v.target_period === "daily" && target !== 1) {
    return { ok: false, error: "Un hábito sí/no diario tiene meta 1. Para más veces, usá meta semanal." };
  }
  if (v.measure === "quantity" && !v.unit.trim()) {
    return { ok: false, error: "Elegí una unidad." };
  }

  // Meta por sesión: solo para sí/no semanales o mensuales.
  const sessionAllowed = v.measure === "boolean" && v.target_period !== "daily";
  const session = sessionAllowed ? parseNumber(v.daily_target) : null;
  if (session === "invalid" || session === 0) {
    return { ok: false, error: "La meta por sesión tiene que ser un número de minutos mayor a 0." };
  }
  if (session !== null && minimum !== null && minimum > session) {
    return { ok: false, error: "El mínimo por sesión no puede ser mayor que la meta por sesión." };
  }

  return {
    ok: true,
    data: {
      name,
      category_id: v.category_id,
      icon: v.icon,
      kind: "positive",
      measure: v.measure,
      unit: v.measure === "quantity" ? v.unit.trim() : null,
      target_value: target,
      target_period: v.target_period,
      // Cantidad: mínimo del día. Sesión: mínimo de minutos por sesión.
      minimum_value: v.measure === "quantity" || session !== null ? minimum : null,
      daily_target: session,
      scheduled_weekdays: weekdays,
      streak_mode: v.streak_mode,
      calendar_keywords: keywords,
      time_of_day,
    },
  };
}

const PERIOD = { daily: "por día", weekly: "por semana", monthly: "por mes" } as const;

/** "13 h por semana", "Todos los días", "3 por semana" */
export function describeTarget(
  h: Pick<Habit, "kind" | "measure" | "unit" | "target_value" | "target_period" | "minimum_value"> &
    Partial<Pick<Habit, "daily_target">>,
): string {
  if (h.kind === "negative") return "A evitar";
  if (h.measure === "boolean") {
    if (h.target_period === "daily") return "Todos los días";
    const base = `${h.target_value ?? 1} ${PERIOD[h.target_period]}`;
    if (!h.daily_target) return base;
    const min = h.minimum_value != null ? `, mín. ${h.minimum_value}` : "";
    return `${base} · ${h.daily_target} min por sesión${min}`;
  }
  const base = `${h.target_value ?? 0} ${h.unit ?? ""} ${PERIOD[h.target_period]}`.replace(/\s+/g, " ");
  return h.minimum_value != null ? `${base} · mín. ${h.minimum_value}` : base;
}
