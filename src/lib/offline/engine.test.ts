import "fake-indexeddb/auto";
import { describe, expect, it, vi } from "vitest";
import { SyncEngine } from "./engine";
import { makeOp, type Op } from "./ops";
import type { SendResult } from "./queue";
import { IdbStore, MemoryStore } from "./store";

/**
 * Servidor de mentira con la misma regla que las funciones SQL de la
 * migración 0006: gana el cambio más reciente y los borrados dejan marca.
 */
class FakeServer {
  rows = new Map<string, { status: string; changedAt: string }>();
  tombstones = new Map<string, string>();
  progress = new Map<string, number>();
  calls = 0;
  offline = false;
  nextError: SendResult | null = null;

  send = async (op: Op): Promise<SendResult> => {
    this.calls++;
    if (this.offline) return { ok: false, message: "TypeError: Failed to fetch" };
    if (this.nextError) {
      const e = this.nextError;
      this.nextError = null;
      return e;
    }
    if (op.kind === "habit_log.set") {
      const row = this.rows.get(op.key);
      const tomb = this.tombstones.get(op.key);
      if ((tomb && tomb >= op.changedAt) || (row && row.changedAt >= op.changedAt)) return { ok: true, applied: false };
      this.rows.set(op.key, { status: op.status, changedAt: op.changedAt });
      return { ok: true, applied: true };
    }
    if (op.kind === "habit_log.delete") {
      const row = this.rows.get(op.key);
      if (row && row.changedAt >= op.changedAt) return { ok: true, applied: false };
      this.rows.delete(op.key);
      this.tombstones.set(op.key, op.changedAt);
      return { ok: true, applied: true };
    }
    if (op.kind === "project_progress.add") {
      if (!this.progress.has(op.rowId)) this.progress.set(op.rowId, op.units);
      return { ok: true, applied: true };
    }
    return { ok: true, applied: true };
  };
}

const at = (hhmm: string) => new Date(`2026-12-20T${hhmm}:00-03:00`);
const tick = (habit: string, hhmm: string, status: "done" | "skipped" = "done") =>
  makeOp({ kind: "habit_log.set", habitId: habit, date: "2026-12-20", status, value: null }, habit, at(hhmm));
const untick = (habit: string, hhmm: string) =>
  makeOp({ kind: "habit_log.delete", habitId: habit, date: "2026-12-20" }, habit, at(hhmm));

function setup(server = new FakeServer()) {
  const store = new MemoryStore();
  const dropped: string[] = [];
  const engine = new SyncEngine({ store, send: server.send, onDropped: (op, msg) => dropped.push(`${op.label}: ${msg}`) });
  return { server, store, engine, dropped };
}

describe("SyncEngine", () => {
  it("con conexión, manda en orden y vacía la cola", async () => {
    const { server, engine, store } = setup();
    await engine.enqueue(tick("a", "10:00"));
    await engine.enqueue(tick("b", "10:01"));
    expect(server.rows.size).toBe(2);
    expect(await store.list()).toEqual([]);
    expect(engine.getState()).toMatchObject({ pending: 0, offline: false });
  });

  it("sin conexión: guarda, junta cambios sobre lo mismo y sincroniza al volver", async () => {
    const { server, engine, store } = setup();
    server.offline = true;
    await engine.enqueue(tick("a", "10:00"));
    await engine.enqueue(tick("b", "10:01"));
    await engine.enqueue(untick("a", "10:02")); // destildó "a": reemplaza al tilde
    await engine.enqueue(tick("a", "10:03")); // y lo volvió a tildar
    expect((await store.list()).length).toBe(2);
    expect(engine.getState()).toMatchObject({ offline: true, pending: 2 });

    server.offline = false;
    await engine.flush({ force: true });
    expect(await store.list()).toEqual([]);
    expect([...server.rows.keys()].sort()).toEqual(["habit_log:a:2026-12-20", "habit_log:b:2026-12-20"]);
  });

  it("se corta la conexión a mitad de camino: lo mandado no se repite, lo demás espera", async () => {
    const { server, engine, store } = setup();
    server.offline = true;
    await engine.enqueue(tick("a", "10:00"));
    await engine.enqueue(tick("b", "10:01"));
    await engine.enqueue(tick("c", "10:02"));

    // Vuelve la conexión, pero se corta después del primero.
    server.offline = false;
    const original = server.send;
    let sent = 0;
    server.send = async (op) => (++sent > 1 ? { ok: false, message: "Failed to fetch" } : original(op));
    const engine2 = new SyncEngine({ store, send: (op) => server.send(op) });
    await engine2.flush({ force: true });
    expect((await store.list()).map((e) => e.op.label)).toEqual(["b", "c"]);

    server.send = original;
    await engine2.flush({ force: true });
    expect(await store.list()).toEqual([]);
    expect(server.rows.size).toBe(3);
  });

  it("reintentar un avance de proyecto no lo duplica (id generado en el celular)", async () => {
    const { server, engine } = setup();
    const add = makeOp(
      { kind: "project_progress.add", rowId: "r1", projectId: "p", date: "2026-12-20", units: 500, note: null },
      "Pasto",
    );
    await server.send(add); // llegó, pero la respuesta se perdió…
    await engine.enqueue(add); // …y se reintenta
    expect(server.progress.size).toBe(1);
  });

  it("si cambiás algo mientras se está mandando, gana el último", async () => {
    const server = new FakeServer();
    const store = new MemoryStore();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let first = true;
    const engine = new SyncEngine({
      store,
      send: async (op) => {
        if (first) {
          first = false;
          await gate; // el primer envío tarda
        }
        return server.send(op);
      },
    });
    const sending = engine.enqueue(tick("a", "10:00"));
    await new Promise((r) => setTimeout(r, 0));
    await store.enqueue(untick("a", "10:05")); // reemplaza en la cola mientras viaja el tilde
    release();
    await sending;
    await engine.flush();
    expect(server.rows.has("habit_log:a:2026-12-20")).toBe(false);
    expect(await store.list()).toEqual([]);
  });

  it("conflicto entre dispositivos: gana el cambio más reciente aunque llegue antes", async () => {
    const server = new FakeServer();
    const phone = setup(server);
    const laptop = setup(server);
    server.offline = true;
    await phone.engine.enqueue(tick("a", "09:00", "skipped")); // celular sin señal, 9:00
    server.offline = false;
    await laptop.engine.enqueue(tick("a", "10:00", "done")); // compu con conexión, 10:00
    await phone.engine.flush({ force: true }); // el celular se conecta a las 11
    expect(server.rows.get("habit_log:a:2026-12-20")?.status).toBe("done");
  });

  it("un tilde viejo no revive algo que destildaste después", async () => {
    const server = new FakeServer();
    const phone = setup(server);
    const laptop = setup(server);
    await laptop.engine.enqueue(tick("a", "09:00"));
    server.offline = true;
    await phone.engine.enqueue(tick("a", "09:30"));
    server.offline = false;
    await laptop.engine.enqueue(untick("a", "10:00"));
    await phone.engine.flush({ force: true });
    expect(server.rows.has("habit_log:a:2026-12-20")).toBe(false);
  });

  it("rechazo permanente: se descarta, se avisa y sigue con lo demás", async () => {
    const { server, engine, dropped } = setup();
    server.nextError = { ok: false, status: 409, code: "23503", message: "el hábito ya no existe" };
    await engine.enqueue(tick("a", "10:00"));
    await engine.enqueue(tick("b", "10:01"));
    expect(dropped).toEqual(["a: el hábito ya no existe"]);
    expect(server.rows.has("habit_log:b:2026-12-20")).toBe(true);
  });

  it("sesión vencida o falta la migración: no se pierde nada, queda esperando", async () => {
    const { server, engine, store, dropped } = setup();
    server.nextError = { ok: false, status: 401, code: "PGRST303", message: "JWT expired" };
    await engine.enqueue(tick("a", "10:00"));
    expect(engine.getState().blocked).toBe("auth");
    server.nextError = { ok: false, status: 404, code: "PGRST202", message: "Could not find the function" };
    await engine.flush({ force: true });
    expect(engine.getState().blocked).toBe("outdated");
    expect((await store.list()).length).toBe(1);
    expect(dropped).toEqual([]);
  });

  it("errores del servidor: reintenta con espera y descarta después de varios intentos", async () => {
    const server = new FakeServer();
    const store = new MemoryStore();
    let now = 0;
    const onDropped = vi.fn();
    const engine = new SyncEngine({
      store,
      now: () => now,
      onDropped,
      send: async () => ({ ok: false, status: 503, message: "Service Unavailable" }),
    });
    await engine.enqueue(tick("a", "10:00"));
    const [entry] = await store.list();
    expect(entry.op).toMatchObject({ attempts: 1, nextAt: 2_000 });
    await engine.flush(); // todavía no pasó la espera
    expect((await store.list())[0].op.attempts).toBe(1);
    for (let i = 0; i < 10; i++) {
      now += 10 * 60_000;
      await engine.flush();
    }
    expect(await store.list()).toEqual([]);
    expect(onDropped).toHaveBeenCalledOnce();
    void server;
  });

  it("avisa cuando se guardó algo nuevo (para chequear logros)", async () => {
    const server = new FakeServer();
    const onApplied = vi.fn();
    const engine = new SyncEngine({ store: new MemoryStore(), send: server.send, onApplied });
    await engine.enqueue(tick("a", "10:00"));
    expect(onApplied).toHaveBeenCalledOnce();
  });
});

describe("IdbStore (IndexedDB)", () => {
  it("guarda en orden, junta cambios y sobrevive a reabrir la app", async () => {
    const name = `test-${Math.random()}`;
    const s1 = new IdbStore(name);
    await s1.enqueue(tick("a", "10:00"));
    await s1.enqueue(tick("b", "10:01"));
    await s1.enqueue(untick("a", "10:02"));
    const s2 = new IdbStore(name); // "cerrar y volver a abrir"
    const list = await s2.list();
    expect(list.map((e) => [e.op.label, e.op.kind])).toEqual([
      ["a", "habit_log.delete"],
      ["b", "habit_log.set"],
    ]);
  });

  it("borrar solo si sigue siendo el mismo cambio", async () => {
    const s = new IdbStore(`test-${Math.random()}`);
    const first = tick("a", "10:00");
    await s.enqueue(first);
    const [{ seq }] = await s.list();
    await s.enqueue(untick("a", "10:05")); // lo reemplaza
    expect(await s.remove(seq, first.id)).toBe(false); // el envío viejo no borra el nuevo
    expect((await s.list())[0].op.kind).toBe("habit_log.delete");
  });

  it("actualiza intentos sin pisar un reemplazo", async () => {
    const s = new IdbStore(`test-${Math.random()}`);
    const op = tick("a", "10:00");
    await s.enqueue(op);
    const [{ seq }] = await s.list();
    await s.update(seq, { ...op, attempts: 3 });
    expect((await s.list())[0].op.attempts).toBe(3);
  });
});
