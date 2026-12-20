/**
 * Fechas "de calendario" como strings ISO `YYYY-MM-DD`.
 *
 * Regla de oro: el "hoy" se calcula UNA vez con la zona horaria del perfil
 * (`todayInTz`). A partir de ahí todo es aritmética de días sobre el string,
 * sin horas ni zonas, así nunca se cuela UTC.
 */

export type ISODate = string;

export const DEFAULT_TIMEZONE = "America/Argentina/Buenos_Aires";

export const TIMEZONE_OPTIONS = [
  { value: "America/Argentina/Buenos_Aires", label: "Argentina (Buenos Aires)" },
  { value: "America/Asuncion", label: "Paraguay (Asunción)" },
  { value: "America/Montevideo", label: "Uruguay (Montevideo)" },
  { value: "America/Santiago", label: "Chile (Santiago)" },
  { value: "America/Sao_Paulo", label: "Brasil (São Paulo)" },
] as const;

const ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

/** Fecha local (YYYY-MM-DD) de un instante en una zona horaria. */
export function todayInTz(tz: string, now: Date = new Date()): ISODate {
  const zone = isValidTimeZone(tz) ? tz : DEFAULT_TIMEZONE;
  // en-CA formatea como YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function toUTC(date: ISODate): Date {
  const m = ISO_RE.exec(date);
  if (!m) throw new Error(`Fecha inválida: ${date}`);
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (d.toISOString().slice(0, 10) !== date) throw new Error(`Fecha inválida: ${date}`);
  return d;
}

function fromUTC(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}

export function addDays(date: ISODate, days: number): ISODate {
  const d = toUTC(date);
  d.setUTCDate(d.getUTCDate() + days);
  return fromUTC(d);
}

/** 0 = domingo … 6 = sábado (igual que `Date#getDay`). */
export function weekdayOf(date: ISODate): number {
  return toUTC(date).getUTCDay();
}

/** Lunes de la semana de `date` (las semanas arrancan el lunes). */
export function startOfWeek(date: ISODate): ISODate {
  const wd = weekdayOf(date);
  return addDays(date, -((wd + 6) % 7));
}

export function startOfMonth(date: ISODate): ISODate {
  return `${date.slice(0, 7)}-01`;
}

/** Días entre `from` y `to` (positivo si `to` es posterior). */
export function daysBetween(from: ISODate, to: ISODate): number {
  return Math.round((toUTC(to).getTime() - toUTC(from).getTime()) / 86_400_000);
}

/** "sábado 20 de diciembre" */
export function formatLongDate(date: ISODate): string {
  return new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(toUTC(date));
}

export const WEEKDAY_LABELS = ["D", "L", "M", "M", "J", "V", "S"] as const;
/** Orden de la semana para mostrar: lunes primero. */
export const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export function endOfMonth(date: ISODate): ISODate {
  const [y, m] = date.split("-").map(Number);
  const d = new Date(Date.UTC(y, m, 0)); // día 0 del mes siguiente = último de este
  return fromUTC(d);
}

export function daysInMonth(date: ISODate): number {
  return Number(endOfMonth(date).slice(8, 10));
}

/** Primer día del mes anterior. */
export function startOfPrevMonth(date: ISODate): ISODate {
  return startOfMonth(addDays(startOfMonth(date), -1));
}

/** Todas las fechas de `from` a `to`, inclusive. */
export function eachDay(from: ISODate, to: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/** "dic", "ene" */
export function shortMonthLabel(date: ISODate): string {
  return new Intl.DateTimeFormat("es-AR", { month: "short", timeZone: "UTC" })
    .format(toUTC(date))
    .replace(".", "");
}

/** "20/12" */
export function shortDayLabel(date: ISODate): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}
