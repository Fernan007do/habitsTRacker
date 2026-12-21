/**
 * Motor de sincronización: manda la cola en orden, de a un cambio.
 * - Si no hay conexión, se frena y espera (no se pierde nada).
 * - Si un cambio se reemplazó mientras se mandaba, el nuevo se manda después.
 * - Si el servidor rechaza un cambio para siempre, se descarta y se avisa.
 */
import type { Op } from "./ops";
import { classifyFailure, MAX_ATTEMPTS, retryDelay, type SendResult } from "./queue";
import type { OpStore } from "./store";

export type SyncState = {
  pending: number;
  syncing: boolean;
  /** Último envío falló por falta de conexión. */
  offline: boolean;
  /** Esperando algo tuyo: volver a iniciar sesión o correr la migración. */
  blocked: null | "auth" | "outdated";
};

export type EngineDeps = {
  store: OpStore;
  send: (op: Op) => Promise<SendResult>;
  now?: () => number;
  /** Un cambio que no se pudo guardar y se descartó. */
  onDropped?: (op: Op, message: string) => void;
  /** Se guardó al menos un cambio nuevo en el servidor. */
  onApplied?: () => void;
  onState?: (s: SyncState) => void;
  /** La cola cambió (para mostrar lo pendiente en pantalla). */
  onQueue?: (ops: Op[]) => void;
  /** Un cambio llegó al servidor (aplicado o ya superado por otro más nuevo). */
  onSynced?: (op: Op) => void;
  /** Para que dos pestañas no manden a la vez (navigator.locks en el navegador). */
  lock?: <T>(fn: () => Promise<T>) => Promise<T>;
};

export class SyncEngine {
  private running = false;
  private again = false;
  private state: SyncState = { pending: 0, syncing: false, offline: false, blocked: null };

  constructor(private deps: EngineDeps) {}

  private now() {
    return this.deps.now?.() ?? Date.now();
  }

  private emit(patch: Partial<SyncState>) {
    this.state = { ...this.state, ...patch };
    this.deps.onState?.(this.state);
  }

  getState() {
    return this.state;
  }

  async refresh() {
    const entries = await this.deps.store.list();
    this.deps.onQueue?.(entries.map((e) => e.op));
    this.emit({ pending: entries.length });
  }

  async enqueue(op: Op) {
    await this.deps.store.enqueue(op);
    await this.refresh();
    await this.flush();
  }

  /** Manda lo pendiente. `force` ignora las esperas entre reintentos (ej.: volvió la conexión). */
  async flush({ force = false }: { force?: boolean } = {}): Promise<void> {
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = true;
    const run = () => this.drain(force);
    try {
      await (this.deps.lock ? this.deps.lock(run) : run());
    } finally {
      this.running = false;
      await this.refresh();
      this.emit({ syncing: false });
    }
  }

  private async drain(force: boolean) {
    let applied = false;
    do {
      this.again = false;
      const entries = await this.deps.store.list();
      if (entries.length) this.emit({ syncing: true, pending: entries.length });

      for (const { seq, op } of entries) {
        // En orden: si el primero tiene que esperar, esperan todos.
        if (!force && op.nextAt > this.now()) break;

        let result: SendResult;
        try {
          result = await this.deps.send(op);
        } catch (e) {
          result = { ok: false, message: e instanceof Error ? e.message : String(e) };
        }

        if (result.ok) {
          await this.deps.store.remove(seq, op.id);
          applied ||= result.applied;
          this.deps.onSynced?.(op);
          this.emit({ offline: false, blocked: null, pending: (await this.deps.store.list()).length });
          continue;
        }

        const failure = classifyFailure(result);
        const attempts = op.attempts + 1;
        if (failure === "permanent" || (failure === "retry" && attempts >= MAX_ATTEMPTS)) {
          await this.deps.store.remove(seq, op.id);
          this.deps.onDropped?.(op, result.message);
          continue;
        }

        await this.deps.store.update(seq, {
          ...op,
          attempts,
          nextAt: failure === "retry" || failure === "network" ? this.now() + retryDelay(attempts) : 0,
        });
        this.emit({
          offline: failure === "network",
          blocked: failure === "auth" || failure === "outdated" ? failure : null,
        });
        return void (applied && this.deps.onApplied?.());
      }
    } while (this.again);
    if (applied) this.deps.onApplied?.();
  }
}
