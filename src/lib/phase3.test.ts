import { describe, expect, it } from "vitest";
import {
  dailyAverage,
  formatMinutes,
  lastSevenDays,
  overLimit,
  screenComparisons,
  screenHabitLog,
  totalLimit,
} from "./screen-time";
import { localHour, slipPatterns, topCounts } from "./stats/slips";

const platforms = [
  { id: "yt", name: "YouTube", daily_limit_minutes: 30, sort_order: 1 },
  { id: "ig", name: "Instagram", daily_limit_minutes: 15, sort_order: 2 },
  { id: "otros", name: "Otros", daily_limit_minutes: null, sort_order: 3 },
];

describe("tiempo de pantalla", () => {
  it("pasarse en cualquier plataforma es falla; sin límite no cuenta", () => {
    const day = [
      { date: "2026-12-20", platform_id: "yt", minutes: 30 },
      { date: "2026-12-20", platform_id: "otros", minutes: 500 },
    ];
    expect(screenHabitLog(day, platforms)).toEqual({ status: "done", value: 530 });
    const over = [...day, { date: "2026-12-20", platform_id: "ig", minutes: 16 }];
    expect(overLimit(over, platforms).map((p) => p.id)).toEqual(["ig"]);
    expect(screenHabitLog(over, platforms).status).toBe("occurred");
  });

  it("límite total = suma de los límites definidos", () => {
    expect(totalLimit(platforms)).toBe(45);
    expect(totalLimit([{ ...platforms[2] }])).toBeNull();
  });

  it("últimos 7 días con columnas por plataforma", () => {
    const rows = lastSevenDays(
      [
        { date: "2026-12-20", platform_id: "yt", minutes: 40 },
        { date: "2026-12-20", platform_id: "ig", minutes: 10 },
        { date: "2026-12-13", platform_id: "yt", minutes: 99 }, // fuera de rango
      ],
      platforms,
      "2026-12-20",
    );
    expect(rows).toHaveLength(7);
    expect(rows[0].date).toBe("2026-12-14");
    expect(rows[6]).toMatchObject({ yt: 40, ig: 10, otros: 0, total: 50, hasData: true });
    expect(rows[0].hasData).toBe(false);
  });

  it("promedio diario solo con días cargados, y comparaciones", () => {
    const entries = [
      { date: "2026-12-14", platform_id: "yt", minutes: 60 },
      { date: "2026-12-15", platform_id: "yt", minutes: 30 },
      { date: "2026-12-15", platform_id: "ig", minutes: 30 },
      { date: "2026-12-08", platform_id: "yt", minutes: 100 },
      { date: "2026-11-10", platform_id: "yt", minutes: 200 },
    ];
    expect(dailyAverage(entries, "2026-12-14", "2026-12-20")).toBe(60);
    expect(dailyAverage(entries, "2026-12-21", "2026-12-27")).toBeNull();
    expect(screenComparisons(entries, "2026-12-20")).toEqual({
      thisWeek: 60,
      lastWeek: 100,
      thisMonth: 73,
      lastMonth: 200,
    });
  });

  it("formatMinutes", () => {
    expect([45, 60, 85].map(formatMinutes)).toEqual(["45 min", "1 h", "1 h 25 min"]);
  });
});

describe("puntos flacos", () => {
  it("hora local según la zona horaria", () => {
    expect(localHour("2026-12-21T02:30:00Z", "America/Argentina/Buenos_Aires")).toBe(23);
    expect(localHour("2026-12-21T03:00:00Z", "America/Asuncion")).toBe(0);
  });

  it("agrupa disparadores sin importar mayúsculas ni espacios", () => {
    expect(topCounts(["Aburrimiento", "aburrimiento ", "Estrés", null, "  ", "aburrimiento"])).toEqual([
      { label: "aburrimiento", count: 3 },
      { label: "Estrés", count: 1 },
    ]);
  });

  it("patrones: día de la semana, franja horaria, sueño y pantalla", () => {
    const p = slipPatterns(
      [
        { date: "2026-12-17", occurred_at: "2026-12-18T01:00:00Z", trigger: "Celular en la cama", emotion: "Cansancio", intensity: 4 }, // jue 22:00
        { date: "2026-12-10", occurred_at: "2026-12-10T23:30:00Z", trigger: "celular en la cama", emotion: "Ansiedad", intensity: 2 }, // jue 20:30
        { date: "2026-12-13", occurred_at: "2026-12-13T15:00:00Z", trigger: "Aburrimiento", emotion: "Cansancio", intensity: null }, // dom 12:00
      ],
      "America/Argentina/Buenos_Aires",
      new Map([
        ["2026-12-17", 5],
        ["2026-12-10", 6],
        ["2026-12-11", 8],
        ["2026-12-12", 7.5],
      ]),
      new Map([
        ["2026-12-17", 180],
        ["2026-12-11", 60],
      ]),
    );
    expect(p.total).toBe(3);
    expect(p.triggers[0]).toEqual({ label: "Celular en la cama", count: 2 });
    expect(p.emotions[0]).toEqual({ label: "Cansancio", count: 2 });
    expect(p.weekdays[4]).toBe(2); // jueves
    expect(p.weekdays[0]).toBe(1); // domingo
    expect(p.bands.map((b) => b.count)).toEqual([0, 0, 1, 2]);
    expect(p.avgIntensity).toBe(3);
    expect(p.sleep).toEqual({ slipDays: 5.5, otherDays: 7.8 });
    expect(p.screen).toEqual({ slipDays: 180, otherDays: 60 });
  });
});

describe("chartSeries", () => {
  it("más de 5 plataformas: las sobrantes van a 'Otras'", async () => {
    const { chartSeries } = await import("./screen-time");
    const many = ["a", "b", "c", "d", "e", "f"].map((id, i) => ({
      id,
      name: id.toUpperCase(),
      daily_limit_minutes: 10,
      sort_order: i,
    }));
    const entries = [
      { date: "2026-12-20", platform_id: "e", minutes: 5 },
      { date: "2026-12-20", platform_id: "f", minutes: 7 },
    ];
    const { rows, series } = chartSeries(entries, many, "2026-12-20");
    expect(series.map((s) => s.name)).toEqual(["A", "B", "C", "D", "Otras"]);
    expect(series.at(-1)).toMatchObject({ limit: 20, weekAvg: 12 });
    expect(rows[6]).toMatchObject({ otras: 12, total: 12 });
    expect(rows[6].e).toBeUndefined();
  });
});
