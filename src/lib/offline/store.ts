/**
 * Dónde vive la cola: IndexedDB en el navegador (sobrevive a cerrar la app)
 * y una versión en memoria para los tests.
 */
import type { Op, QueueEntry } from "./ops";
import { planEnqueue } from "./queue";

export interface OpStore {
  /** Pendientes, en orden. */
  list(): Promise<QueueEntry[]>;
  /** Agrega o junta con uno pendiente (ver planEnqueue), de forma atómica. */
  enqueue(op: Op): Promise<void>;
  /** Actualiza intentos/espera, solo si sigue siendo el mismo cambio. */
  update(seq: number, op: Op): Promise<void>;
  /** Borra solo si sigue siendo el mismo cambio (si mientras tanto lo reemplazaste, queda el nuevo). */
  remove(seq: number, opId: string): Promise<boolean>;
}

export class MemoryStore implements OpStore {
  private entries: QueueEntry[] = [];
  private seq = 0;

  async list() {
    return this.entries.map((e) => ({ ...e, op: { ...e.op } }));
  }
  async enqueue(op: Op) {
    const plan = planEnqueue(this.entries, op);
    if (plan.type === "append") this.entries.push({ seq: ++this.seq, op });
    else if (plan.type === "replace") this.entries = this.entries.map((e) => (e.seq === plan.seq ? { seq: e.seq, op: plan.op } : e));
    else this.entries = this.entries.filter((e) => e.seq !== plan.seq);
  }
  async update(seq: number, op: Op) {
    this.entries = this.entries.map((e) => (e.seq === seq && e.op.id === op.id ? { seq, op } : e));
  }
  async remove(seq: number, opId: string) {
    const before = this.entries.length;
    this.entries = this.entries.filter((e) => !(e.seq === seq && e.op.id === opId));
    return this.entries.length < before;
  }
}

const DB_NAME = "habitos-offline";
const STORE = "queue";

function openDb(name = DB_NAME): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) {
        req.result.createObjectStore(STORE, { keyPath: "seq", autoIncrement: true });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

type Row = { seq?: number; op: Op };

export class IdbStore implements OpStore {
  private db: Promise<IDBDatabase>;
  constructor(name = DB_NAME) {
    this.db = openDb(name);
  }

  /** Corre `work` en una transacción y resuelve cuando termina (todo o nada). */
  private async tx<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore, done: (v: T) => void) => void): Promise<T> {
    const db = await this.db;
    return new Promise<T>((resolve, reject) => {
      const t = db.transaction(STORE, mode);
      let result: T;
      t.oncomplete = () => resolve(result);
      t.onerror = () => reject(t.error);
      t.onabort = () => reject(t.error);
      work(t.objectStore(STORE), (v) => (result = v));
    });
  }

  list() {
    return this.tx<QueueEntry[]>("readonly", (s, done) => {
      const req = s.getAll();
      req.onsuccess = () => done((req.result as QueueEntry[]).sort((a, b) => a.seq - b.seq));
    });
  }

  enqueue(op: Op) {
    return this.tx<void>("readwrite", (s, done) => {
      const req = s.getAll();
      req.onsuccess = () => {
        const plan = planEnqueue(req.result as QueueEntry[], op);
        if (plan.type === "append") s.add({ op } satisfies Row);
        else if (plan.type === "replace") s.put({ seq: plan.seq, op: plan.op });
        else s.delete(plan.seq);
        done();
      };
    });
  }

  update(seq: number, op: Op) {
    return this.tx<void>("readwrite", (s, done) => {
      const req = s.get(seq);
      req.onsuccess = () => {
        if ((req.result as QueueEntry | undefined)?.op.id === op.id) s.put({ seq, op });
        done();
      };
    });
  }

  remove(seq: number, opId: string) {
    return this.tx<boolean>("readwrite", (s, done) => {
      const req = s.get(seq);
      req.onsuccess = () => {
        const same = (req.result as QueueEntry | undefined)?.op.id === opId;
        if (same) s.delete(seq);
        done(same);
      };
    });
  }
}
