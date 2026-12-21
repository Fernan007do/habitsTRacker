/**
 * Reglas de la cola (funciones puras): cómo se juntan los cambios,
 * cuánto esperar entre reintentos y qué hacer con cada error.
 */
import type { Op, QueueEntry } from "./ops";

export type EnqueuePlan =
  | { type: "append" }
  | { type: "replace"; seq: number; op: Op }
  | { type: "remove"; seq: number };

/**
 * Qué hacer con un cambio nuevo:
 * - Si ya hay uno pendiente sobre lo mismo, se reemplaza en su lugar (queda el último).
 * - Los cambios de estado de un proyecto se combinan.
 * - Borrar un avance que todavía no se mandó: se cancelan los dos.
 * Reemplazar en el lugar mantiene el orden (ej.: la nota de recaída va
 * después del registro que la origina).
 */
export function planEnqueue(entries: QueueEntry[], op: Op): EnqueuePlan {
  const existing = entries.find((e) => e.op.key === op.key);
  if (!existing) return { type: "append" };
  const prev = existing.op;

  if (op.kind === "project_progress.delete" && prev.kind === "project_progress.add") {
    return { type: "remove", seq: existing.seq };
  }
  if (op.kind === "project.update" && prev.kind === "project.update") {
    return { type: "replace", seq: existing.seq, op: { ...op, patch: { ...prev.patch, ...op.patch } } };
  }
  if (op.kind === "slip_note.add") return { type: "append" }; // ids únicos: nunca debería pasar
  return { type: "replace", seq: existing.seq, op };
}

/** Espera creciente entre reintentos: 2 s, 4 s, 8 s… hasta 5 min. */
export function retryDelay(attempts: number): number {
  return Math.min(2_000 * 2 ** Math.max(0, attempts - 1), 5 * 60_000);
}

/** Después de tantos errores raros del servidor, se descarta el cambio y se avisa. */
export const MAX_ATTEMPTS = 8;

/** Respuesta normalizada de un envío. */
export type SendResult =
  | { ok: true; applied: boolean }
  | { ok: false; status?: number; code?: string; message: string };

export type Failure = "network" | "auth" | "outdated" | "permanent" | "retry";

/**
 * - network: no hay conexión → esperar.
 * - auth: la sesión venció → esperar a que vuelvas a entrar (no se pierde nada).
 * - outdated: falta correr la migración (función o columna inexistente) → esperar.
 * - permanent: el servidor lo rechaza siempre (ej.: el hábito ya no existe) → descartar y avisar.
 * - retry: error del servidor → reintentar más tarde.
 */
export function classifyFailure(r: Extract<SendResult, { ok: false }>): Failure {
  const code = r.code ?? "";
  if (!r.status || /failed to fetch|networkerror|load failed|network request failed/i.test(r.message)) {
    return "network";
  }
  if (r.status === 401 || code === "PGRST301" || code === "PGRST303" || /jwt/i.test(r.message)) return "auth";
  if (["PGRST202", "PGRST204", "PGRST205", "42883", "42703"].includes(code)) return "outdated";
  if (/^(23|22)/.test(code) || code === "42501" || code === "P0002" || r.status === 403) return "permanent";
  if (r.status >= 400 && r.status < 500) return "permanent";
  return "retry";
}
