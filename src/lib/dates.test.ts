import { describe, expect, it } from "vitest";
import {
  addDays,
  daysBetween,
  formatLongDate,
  startOfMonth,
  startOfWeek,
  todayInTz,
  weekdayOf,
} from "./dates";

describe("todayInTz", () => {
  it("de madrugada en UTC todavía es ayer en Buenos Aires", () => {
    const now = new Date("2026-12-21T02:30:00Z"); // 23:30 del 20 en BA
    expect(todayInTz("America/Argentina/Buenos_Aires", now)).toBe("2026-12-20");
    expect(todayInTz("UTC", now)).toBe("2026-12-21");
  });

  it("Asunción usa UTC-3 todo el año", () => {
    expect(todayInTz("America/Asuncion", new Date("2027-03-15T02:59:00Z"))).toBe("2027-03-14");
    expect(todayInTz("America/Asuncion", new Date("2027-03-15T03:00:00Z"))).toBe("2027-03-15");
  });

  it("el mismo instante da fechas distintas según la zona", () => {
    const now = new Date("2026-12-31T23:30:00Z");
    expect(todayInTz("America/Argentina/Buenos_Aires", now)).toBe("2026-12-31");
    expect(todayInTz("Asia/Tokyo", now)).toBe("2027-01-01");
  });

  it("una zona inválida cae en Buenos Aires", () => {
    const now = new Date("2026-12-21T02:30:00Z");
    expect(todayInTz("Marte/Olympus", now)).toBe("2026-12-20");
  });
});

describe("aritmética de fechas", () => {
  it("addDays cruza meses y años", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("respeta los años bisiestos", () => {
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2028-02-29", 1)).toBe("2028-03-01");
    expect(daysBetween("2028-02-01", "2028-03-01")).toBe(29);
  });

  it("rechaza fechas que no existen", () => {
    expect(() => addDays("2027-02-29", 1)).toThrow();
  });

  it("weekdayOf y startOfWeek (lunes)", () => {
    expect(weekdayOf("2026-12-20")).toBe(0); // domingo
    expect(startOfWeek("2026-12-20")).toBe("2026-12-14");
    expect(startOfWeek("2026-12-14")).toBe("2026-12-14");
    expect(startOfWeek("2027-01-01")).toBe("2026-12-28"); // la semana cruza el año
  });

  it("startOfMonth y daysBetween", () => {
    expect(startOfMonth("2026-12-20")).toBe("2026-12-01");
    expect(daysBetween("2026-12-20", "2027-01-10")).toBe(21);
    expect(daysBetween("2027-01-10", "2026-12-20")).toBe(-21);
  });

  it("formatLongDate en español", () => {
    expect(formatLongDate("2026-12-20")).toBe("domingo, 20 de diciembre");
  });
});

describe("meses", () => {
  it("endOfMonth y daysInMonth, con bisiestos", async () => {
    const { endOfMonth, daysInMonth, startOfPrevMonth, eachDay } = await import("./dates");
    expect(endOfMonth("2026-12-20")).toBe("2026-12-31");
    expect(daysInMonth("2027-02-10")).toBe(28);
    expect(daysInMonth("2028-02-10")).toBe(29);
    expect(startOfPrevMonth("2027-01-15")).toBe("2026-12-01");
    expect(startOfPrevMonth("2027-03-31")).toBe("2027-02-01");
    expect(eachDay("2026-12-30", "2027-01-02")).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });
});
