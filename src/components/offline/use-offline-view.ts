"use client";

import { useMemo } from "react";
import type { Op } from "@/lib/offline/ops";
import { useOffline } from "./offline-provider";

/**
 * Datos del servidor + lo que cargaste sin conexión (o lo que se mandó
 * después de que esos datos se generaron). Devuelve una `key`: cambiala en
 * el componente que guarda estado a partir de estos datos, para que arranque
 * de nuevo con la versión actualizada.
 * `apply` tiene que ser estable (definida fuera del componente).
 */
export function useOfflineView<T>(base: T, loadedAt: number, apply: (base: T, ops: Op[]) => T) {
  const { ready, opsSince } = useOffline();
  return useMemo(() => {
    if (!ready) return { value: base, key: "server" };
    const ops = opsSince(loadedAt);
    return ops.length ? { value: apply(base, ops), key: "offline" } : { value: base, key: "server" };
  }, [ready, base, loadedAt, opsSince, apply]);
}
