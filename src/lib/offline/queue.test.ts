import { describe, expect, it } from "vitest";
import { makeOp, opKey, uuid, type Op, type QueueEntry } from "./ops";
import { classifyFailure, planEnqueue, retryDelay } from "./queue";

const tick = (habitId: string, date = "2026-12-20") =>
  makeOp({ kind: "habit_log.set", habitId, date, status: "done", value: null }, habitId);
const entries = (...ops: Op[]): QueueEntry[] => ops.map((op, i) => ({ seq: i + 1, op }));

describe("planEnqueue", () => {
  it("un cambio sobre algo nuevo va al final", () => {
    expect(planEnqueue(entries(tick("a")), tick("b"))).toEqual({ type: "append" });
  });

  it("tildar y destildar lo mismo sin conexión: queda solo el último, en el mismo lugar", () => {
    const q = entries(tick("a"), tick("b"));
    const untick = makeOp({ kind: "habit_log.delete", habitId: "a", date: "2026-12-20" }, "a");
    expect(planEnqueue(q, untick)).toEqual({ type: "replace", seq: 1, op: untick });
  });

  it("el mismo hábito en otro día es otro cambio", () => {
    expect(planEnqueue(entries(tick("a", "2026-12-19")), tick("a", "2026-12-20"))).toEqual({ type: "append" });
  });

  it("borrar un avance que no se llegó a mandar cancela los dos", () => {
    const add = makeOp(
      { kind: "project_progress.add", rowId: "r1", projectId: "p", date: "2026-12-20", units: 100, note: null },
      "Pasto",
    );
    const del = makeOp({ kind: "project_progress.delete", rowId: "r1" }, "Pasto");
    expect(planEnqueue(entries(add), del)).toEqual({ type: "remove", seq: 1 });
  });

  it("los cambios de un proyecto se combinan", () => {
    const a = makeOp({ kind: "project.update", projectId: "p", patch: { status: "done" } }, "Pasto");
    const b = makeOp({ kind: "project.update", projectId: "p", patch: { completed_at: "2026-12-20T10:00:00Z" } }, "Pasto");
    const plan = planEnqueue(entries(a), b);
    expect(plan).toMatchObject({ type: "replace", seq: 1 });
    expect(plan.type === "replace" && plan.op.kind === "project.update" && plan.op.patch).toEqual({
      status: "done",
      completed_at: "2026-12-20T10:00:00Z",
    });
  });
});

describe("claves e ids", () => {
  it("tildar y destildar comparten clave", () => {
    expect(opKey({ kind: "habit_log.set", habitId: "h", date: "d", status: "done", value: null })).toBe(
      opKey({ kind: "habit_log.delete", habitId: "h", date: "d" }),
    );
  });
  it("uuid con formato válido", () => {
    expect(uuid()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe("reintentos y errores", () => {
  it("espera creciente con tope", () => {
    expect([1, 2, 3].map(retryDelay)).toEqual([2_000, 4_000, 8_000]);
    expect(retryDelay(50)).toBe(300_000);
  });

  it("clasifica cada error", () => {
    expect(classifyFailure({ ok: false, message: "TypeError: Failed to fetch" })).toBe("network");
    expect(classifyFailure({ ok: false, status: 0, message: "" })).toBe("network");
    expect(classifyFailure({ ok: false, status: 401, code: "PGRST303", message: "JWT expired" })).toBe("auth");
    expect(classifyFailure({ ok: false, status: 404, code: "PGRST202", message: "Could not find the function" })).toBe(
      "outdated",
    );
    expect(classifyFailure({ ok: false, status: 409, code: "23503", message: "violates foreign key" })).toBe("permanent");
    expect(classifyFailure({ ok: false, status: 400, code: "P0002", message: "No existe el registro" })).toBe("permanent");
    expect(classifyFailure({ ok: false, status: 503, message: "Service Unavailable" })).toBe("retry");
  });
});
