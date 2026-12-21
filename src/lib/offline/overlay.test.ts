import { describe, expect, it } from "vitest";
import { makeOp } from "./ops";
import { overlayCheckin, overlayLogs, overlayProgress, overlayProjects, overlayScreen } from "./overlay";

const D = "2026-12-20";

describe("overlay de cambios pendientes", () => {
  it("tildes y destildes sobre los registros guardados", () => {
    const logs = [
      { habit_id: "a", date: D, status: "done" as const, value: null },
      { habit_id: "b", date: D, status: "done" as const, value: null },
    ];
    const ops = [
      makeOp({ kind: "habit_log.delete", habitId: "a", date: D }, "a"),
      makeOp({ kind: "habit_log.set", habitId: "c", date: D, status: "minimum", value: 20 }, "c"),
      makeOp({ kind: "habit_log.set", habitId: "b", date: D, status: "skipped", value: null }, "b"),
    ];
    const out = overlayLogs(logs, ops);
    expect(out.find((l) => l.habit_id === "a")).toBeUndefined();
    expect(out.find((l) => l.habit_id === "b")?.status).toBe("skipped");
    expect(out.find((l) => l.habit_id === "c")).toMatchObject({ status: "minimum", value: 20 });
  });

  it("check-in solo del día pedido", () => {
    const op = makeOp({ kind: "checkin.set", date: D, energy: 4, mood: null, sleepHours: 7, note: null }, "Check-in");
    expect(overlayCheckin(null, D, [op])).toEqual({ energy: 4, mood: null, sleep_hours: 7, note: null });
    expect(overlayCheckin(null, "2026-12-19", [op])).toBeNull();
  });

  it("tiempo de pantalla reemplaza por día y plataforma", () => {
    const out = overlayScreen([{ date: D, platform_id: "ig", minutes: 90 }], [
      makeOp({ kind: "screen_time.set", date: D, platformId: "ig", minutes: 30 }, "IG"),
    ]);
    expect(out).toEqual([{ date: D, platform_id: "ig", minutes: 30 }]);
  });

  it("avances: agrega sin duplicar y borra", () => {
    const add = makeOp({ kind: "project_progress.add", rowId: "r2", projectId: "p", date: D, units: 5, note: null }, "P");
    const rows = [{ id: "r1", project_id: "p", date: D, units_done: 10, note: null }];
    expect(overlayProgress(rows, [add, add]).map((r) => r.id)).toEqual(["r2", "r1"]);
    expect(overlayProgress(rows, [makeOp({ kind: "project_progress.delete", rowId: "r1" }, "P")])).toEqual([]);
  });

  it("estado de proyectos", () => {
    const out = overlayProjects([{ id: "p", status: "active", completed_at: null }], [
      makeOp({ kind: "project.update", projectId: "p", patch: { status: "done", completed_at: "x" } }, "P"),
    ]);
    expect(out[0]).toMatchObject({ status: "done", completed_at: "x" });
  });
});
