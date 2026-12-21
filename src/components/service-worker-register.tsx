"use client";

import { useEffect } from "react";

/**
 * Registra /sw.js: notificaciones siempre y, en producción, el modo sin conexión
 * (?cache=1). En desarrollo no guarda nada, así siempre ves el código nuevo.
 */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const url = process.env.NODE_ENV === "production" ? "/sw.js?cache=1" : "/sw.js";
    navigator.serviceWorker.register(url, { scope: "/", updateViaCache: "none" }).catch(() => {
      // Navegador sin soporte o modo privado: la app funciona igual, sin notificaciones ni modo sin conexión.
    });
  }, []);
  return null;
}
