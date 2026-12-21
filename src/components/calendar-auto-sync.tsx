"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { ensureTodaySync } from "@/app/(app)/calendar-actions";

/**
 * Respaldo del cron: una vez por apertura de la app pregunta si la
 * sincronización de hoy ya anduvo; si no, la hace y refresca la pantalla.
 */
export function CalendarAutoSync() {
  const router = useRouter();
  const done = useRef(false);

  useEffect(() => {
    if (done.current) return;
    done.current = true;
    ensureTodaySync()
      .then((r) => {
        if (r.ran) router.refresh();
      })
      .catch(() => {
        // Sin conexión: se intenta la próxima vez que abras la app.
      });
  }, [router]);

  return null;
}
