"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { useAchievements } from "@/components/achievements/achievements-provider";
import { SyncEngine, type SyncState } from "@/lib/offline/engine";
import { makeOp, type Op, type OpPayload } from "@/lib/offline/ops";
import { sendOp } from "@/lib/offline/send";
import { IdbStore, MemoryStore, type OpStore } from "@/lib/offline/store";

/** Cada cuánto reintentar mientras haya cambios pendientes. */
const POLL_MS = 30_000;
const CHANNEL = "habitos-offline";
/** Después de guardar, esperar un poco antes de actualizar la copia sin conexión (junta varios toques). */
const REFRESH_DEBOUNCE_MS = 5_000;

/** Pide al service worker que actualice la copia de Hoy y Proyectos para usar sin señal. */
function refreshOfflineCopy() {
  if (typeof navigator === "undefined" || !navigator.onLine) return;
  navigator.serviceWorker?.controller?.postMessage({ type: "refresh-pages" });
}

type OfflineContext = {
  /** Guarda un cambio: lo manda ya si hay conexión, o lo deja en la cola. */
  enqueue: (payload: OpPayload, label: string) => void;
  state: SyncState & { online: boolean };
  /** Ya se leyó la cola guardada (al abrir la app). */
  ready: boolean;
  /**
   * Cambios a mostrar sobre datos cargados en `loadedAt` (ms): los pendientes
   * y los que se mandaron después de esa carga. Así la pantalla muestra lo que
   * cargaste aunque la copia guardada (o la del navegador) sea anterior.
   */
  opsSince: (loadedAt: number) => Op[];
};

const Ctx = createContext<OfflineContext | null>(null);

export function useOffline(): OfflineContext {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useOffline necesita <OfflineProvider>.");
  return ctx;
}

function makeStore(): OpStore {
  try {
    if (typeof indexedDB !== "undefined") return new IdbStore();
  } catch {
    // Navegación privada sin IndexedDB: la cola vive mientras la pestaña esté abierta.
  }
  return new MemoryStore();
}

function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export function OfflineProvider({ children }: { children: React.ReactNode }) {
  const { requestCheck } = useAchievements();
  const [state, setState] = useState<SyncState>({ pending: 0, syncing: false, offline: false, blocked: null });
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const [ready, setReady] = useState(false);
  const queued = useRef<Op[]>([]);
  const synced = useRef<{ op: Op; at: number }[]>([]);
  const engine = useRef<SyncEngine | null>(null);
  const store = useRef<OpStore | null>(null);
  const channel = useRef<BroadcastChannel | null>(null);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const checkRef = useRef(requestCheck);
  useEffect(() => {
    checkRef.current = requestCheck;
  }, [requestCheck]);

  useEffect(() => {
    const s = makeStore();
    store.current = s;
    const e = new SyncEngine({
      store: s,
      send: sendOp,
      onState: setState,
      onQueue: (ops) => (queued.current = ops),
      onSynced: (op) => (synced.current = [...synced.current.slice(-200), { op, at: Date.now() }]),
      onApplied: () => {
        checkRef.current();
        if (refreshTimer.current) clearTimeout(refreshTimer.current);
        refreshTimer.current = setTimeout(refreshOfflineCopy, REFRESH_DEBOUNCE_MS);
      },
      onDropped: (op, message) => toast.error(`No se pudo guardar «${op.label}»: ${message}`, { duration: 10_000 }),
      lock:
        typeof navigator !== "undefined" && navigator.locks
          ? <T,>(fn: () => Promise<T>) => navigator.locks.request("habitos-sync", fn) as Promise<T>
          : undefined,
    });
    engine.current = e;

    // Lo que quedó de antes, para mostrarlo y mandarlo.
    void e.refresh().then(() => {
      setReady(true);
      void e.flush({ force: true });
    });
    // Al abrir la app con señal, la copia sin conexión se pone al día.
    if (navigator.serviceWorker?.controller) refreshOfflineCopy();
    else navigator.serviceWorker?.ready.then(() => setTimeout(refreshOfflineCopy, 1_000)).catch(() => {});

    const goOnline = () => void e.flush({ force: true });
    const onVisible = () => document.visibilityState === "visible" && void e.flush();
    window.addEventListener("online", goOnline);
    document.addEventListener("visibilitychange", onVisible);

    // Otras pestañas avisan cuando agregan algo.
    if ("BroadcastChannel" in window) {
      channel.current = new BroadcastChannel(CHANNEL);
      channel.current.onmessage = () => void e.refresh();
    }
    return () => {
      window.removeEventListener("online", goOnline);
      document.removeEventListener("visibilitychange", onVisible);
      channel.current?.close();
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, []);

  // Reintento periódico mientras quede algo pendiente.
  useEffect(() => {
    if (state.pending === 0) return;
    const t = setInterval(() => void engine.current?.flush(), POLL_MS);
    return () => clearInterval(t);
  }, [state.pending]);

  const enqueue = useCallback((payload: OpPayload, label: string) => {
    const op = makeOp(payload, label);
    const e = engine.current;
    if (!e) {
      // Antes de que monte (no debería pasar: se escribe al tocar algo).
      void makeStore().enqueue(op);
      return;
    }
    void e.enqueue(op).then(() => channel.current?.postMessage("changed"));
  }, []);

  const opsSince = useCallback(
    (loadedAt: number) => [
      ...synced.current.filter((s) => s.at > loadedAt).map((s) => s.op),
      ...queued.current,
    ],
    [],
  );

  return (
    <Ctx.Provider value={{ enqueue, state: { ...state, online: online && !state.offline }, ready, opsSince }}>
      {children}
    </Ctx.Provider>
  );
}
