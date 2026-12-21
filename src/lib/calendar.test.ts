import ical from "node-ical";
import { describe, expect, it } from "vitest";
import { eventsOnDay, formatSyncTime, matchPlans, normalize } from "./calendar";

const BA = "America/Argentina/Buenos_Aires";
const cal = (events: string) =>
  ical.sync.parseICS(
    `BEGIN:VCALENDAR\nVERSION:2.0\n${events.trim()}\nEND:VCALENDAR`,
  );

const ICS = cal(`
BEGIN:VEVENT
UID:a
DTSTART;TZID=${BA}:20261220T183000
DTEND;TZID=${BA}:20261220T193000
SUMMARY:Entrenamiento piernas
END:VEVENT
BEGIN:VEVENT
UID:b
DTSTART;TZID=${BA}:20261201T070000
DTEND;TZID=${BA}:20261201T073000
RRULE:FREQ=DAILY
EXDATE;TZID=${BA}:20261219T070000
SUMMARY:Desayuno
END:VEVENT
BEGIN:VEVENT
UID:c
DTSTART;VALUE=DATE:20261220
DTEND;VALUE=DATE:20261221
SUMMARY:Salida al campo
END:VEVENT
BEGIN:VEVENT
UID:d
DTSTART:20261221T005000Z
DTEND:20261221T013000Z
SUMMARY:a dormir
END:VEVENT
BEGIN:VEVENT
UID:e
DTSTART;TZID=${BA}:20261220T100000
DTEND;TZID=${BA}:20261220T110000
STATUS:CANCELLED
SUMMARY:Guitarra
END:VEVENT
`);

describe("eventsOnDay", () => {
  it("toma los de hoy en tu zona: con hora, repetidos y de todo el día; ignora cancelados", () => {
    expect(eventsOnDay(ICS, "2026-12-20", BA)).toEqual([
      { title: "Salida al campo", start: null },
      { title: "Desayuno", start: "07:00" },
      { title: "Entrenamiento piernas", start: "18:30" },
      // 00:50 UTC del 21 son las 21:50 del 20 en Argentina.
      { title: "a dormir", start: "21:50" },
    ]);
  });

  it("respeta las excepciones de un evento repetido (EXDATE)", () => {
    expect(eventsOnDay(ICS, "2026-12-19", BA)).toEqual([]);
  });

  it("el mismo evento cae en otro día según la zona horaria", () => {
    // En UTC, "a dormir" es el 21 a las 00:50.
    expect(eventsOnDay(ICS, "2026-12-21", "UTC").map((e) => e.title)).toContain(
      "a dormir",
    );
    expect(
      eventsOnDay(ICS, "2026-12-21", BA).map((e) => e.title),
    ).not.toContain("a dormir");
  });

  it("año bisiesto: un evento diario incluye el 29 de febrero", () => {
    const leap = cal(`
BEGIN:VEVENT
UID:l
DTSTART;TZID=America/Asuncion:20280201T080000
DTEND;TZID=America/Asuncion:20280201T083000
RRULE:FREQ=DAILY
SUMMARY:Lectura
END:VEVENT`);
    expect(eventsOnDay(leap, "2028-02-29", "America/Asuncion")).toEqual([
      { title: "Lectura", start: "08:00" },
    ]);
  });
});

describe("matchPlans", () => {
  const habits = [
    {
      id: "pred",
      kind: "positive" as const,
      calendar_keywords: ["predicación", "Salida"],
    },
    {
      id: "entreno",
      kind: "positive" as const,
      calendar_keywords: ["Entrenamiento"],
    },
    {
      id: "lectura",
      kind: "positive" as const,
      calendar_keywords: ["Desayuno"],
    },
    { id: "neg", kind: "negative" as const, calendar_keywords: ["Desayuno"] },
    { id: "sin", kind: "positive" as const, calendar_keywords: [] },
  ];

  it("cruza sin importar mayúsculas ni tildes, y nunca planifica hábitos a evitar", () => {
    const plans = matchPlans(
      [
        { title: "PREDICACION en el barrio", start: "09:00" },
        { title: "Entrenamiento torso", start: "18:00" },
        { title: "Desayuno", start: "07:00" },
      ],
      habits,
    );
    expect(plans.map((p) => p.habitId).sort()).toEqual([
      "entreno",
      "lectura",
      "pred",
    ]);
  });

  it("si varios eventos coinciden, gana el que tiene hora más temprana", () => {
    const [plan] = matchPlans(
      [
        { title: "Salida al campo", start: null },
        { title: "Salida a revisitas", start: "16:00" },
        { title: "Salida temprano", start: "08:30" },
      ],
      habits.slice(0, 1),
    );
    expect(plan).toEqual({
      habitId: "pred",
      title: "Salida temprano",
      start: "08:30",
    });
  });

  it("normalize", () => {
    expect(normalize("  Predicación ")).toBe("predicacion");
  });
});

describe("formatSyncTime", () => {
  it("hoy, ayer u otra fecha, en tu zona", () => {
    expect(formatSyncTime("2026-12-20T07:07:00Z", BA, "2026-12-20")).toBe(
      "hoy 04:07",
    );
    // 02:00 UTC del 20 = 23:00 del 19 en Argentina.
    expect(formatSyncTime("2026-12-20T02:00:00Z", BA, "2026-12-20")).toBe(
      "ayer 23:00",
    );
    expect(formatSyncTime("2026-03-01T12:00:00Z", BA, "2026-12-20")).toBe(
      "01/03 09:00",
    );
  });
});
