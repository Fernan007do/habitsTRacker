/**
 * Google Calendar → hábitos planificados (funciones puras).
 * Se lee el calendario en formato iCal, se toman los eventos de HOY en tu
 * zona horaria y se cruzan con las palabras clave de cada hábito.
 * Planificado nunca es hecho: eso lo confirmás vos en la pantalla Hoy.
 */
import ical, {
  type CalendarResponse,
  type ParameterValue,
  type VEvent,
} from "node-ical";
import { isValidTimeZone, todayInTz, type ISODate } from "./dates";

export type DayEvent = {
  title: string;
  /** "HH:MM" en tu zona; null = todo el día. */
  start: string | null;
};

export type PlannableHabit = {
  id: string;
  kind: "positive" | "negative";
  calendar_keywords: string[] | null;
};

export type Plan = { habitId: string; title: string; start: string | null };

/** Minúsculas y sin tildes, para que "Predicación" coincida con "predicacion". */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

const textOf = (v: ParameterValue | undefined): string =>
  typeof v === "string"
    ? v
    : v && typeof v === "object" && "val" in v
      ? String(v.val)
      : "";

function localTime(date: Date, timezone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

/**
 * Día de un evento de todo el día. node-ical lo arma como medianoche en la
 * zona del servidor, así que se leen las partes locales de la fecha.
 */
function fullDayOf(date: Date): ISODate {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

/** Eventos de un día (en tu zona), con las repeticiones ya expandidas. */
export function eventsOnDay(
  cal: CalendarResponse,
  day: ISODate,
  timezone: string,
): DayEvent[] {
  const tz = isValidTimeZone(timezone) ? timezone : "UTC";
  // Rango amplio (±1 día) y después se filtra por fecha local: cubre cualquier huso.
  const middle = Date.parse(`${day}T12:00:00Z`);
  const from = new Date(middle - 36 * 3600_000);
  const to = new Date(middle + 36 * 3600_000);

  const out: DayEvent[] = [];
  for (const item of Object.values(cal)) {
    if (
      !item ||
      typeof item !== "object" ||
      !("type" in item) ||
      item.type !== "VEVENT"
    )
      continue;
    const event = item as VEvent;
    if (event.status === "CANCELLED") continue;

    for (const inst of ical.expandRecurringEvent(event, { from, to })) {
      if (inst.event.status === "CANCELLED") continue;
      const title = textOf(inst.summary).trim();
      if (!title) continue;
      if (inst.isFullDay) {
        if (fullDayOf(inst.start) === day) out.push({ title, start: null });
      } else if (todayInTz(tz, inst.start) === day) {
        out.push({ title, start: localTime(inst.start, tz) });
      }
    }
  }
  // Primero los de todo el día, después por hora.
  return out.sort(
    (a, b) =>
      (a.start ?? "").localeCompare(b.start ?? "") ||
      a.title.localeCompare(b.title),
  );
}

/**
 * Cruza eventos con hábitos: un evento planifica un hábito si su título
 * contiene alguna de sus palabras clave. Si hay varios, gana el más temprano.
 * Los hábitos a evitar nunca se planifican.
 */
export function matchPlans(
  events: DayEvent[],
  habits: PlannableHabit[],
): Plan[] {
  const plans = new Map<string, Plan>();
  for (const h of habits) {
    if (h.kind !== "positive") continue;
    const keywords = (h.calendar_keywords ?? []).map(normalize).filter(Boolean);
    if (!keywords.length) continue;
    for (const e of events) {
      const title = normalize(e.title);
      if (!keywords.some((k) => title.includes(k))) continue;
      const prev = plans.get(h.id);
      // Uno con hora le gana a uno de todo el día; entre dos con hora, el más temprano.
      const better =
        !prev ||
        (prev.start === null && e.start !== null) ||
        (e.start !== null && prev.start !== null && e.start < prev.start);
      if (better)
        plans.set(h.id, { habitId: h.id, title: e.title, start: e.start });
    }
  }
  return [...plans.values()];
}

/** "hoy 04:07", "ayer 21:30" o "18/12 04:07". */
export function formatSyncTime(
  iso: string,
  timezone: string,
  today: ISODate,
): string {
  const date = new Date(iso);
  const day = todayInTz(timezone, date);
  const time = localTime(date, timezone);
  if (day === today) return `hoy ${time}`;
  const y = new Date(`${today}T00:00:00Z`);
  y.setUTCDate(y.getUTCDate() - 1);
  if (day === y.toISOString().slice(0, 10)) return `ayer ${time}`;
  return `${day.slice(8, 10)}/${day.slice(5, 7)} ${time}`;
}
