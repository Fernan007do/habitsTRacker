"use client";

import { useEffect } from "react";

/** Registra /sw.js (notificaciones). No cachea nada: la app siempre trae datos frescos. */
export function ServiceWorkerRegister() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch(() => {
        // Navegador sin soporte o modo privado: la app funciona igual, sin notificaciones.
      });
  }, []);
  return null;
}
