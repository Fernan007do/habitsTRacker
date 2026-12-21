"use client";

import { useCallback, useState } from "react";
import { useOffline } from "@/components/offline/offline-provider";
import type { LogLite } from "@/lib/habits";
import type { LogStatus } from "@/lib/supabase/types";

export type LogChange = { status: LogStatus; value: number | null } | null;

/**
 * Registros de HOY con actualización optimista: la UI cambia al instante y
 * el cambio va a la cola sin conexión, que lo manda en orden (ya, o cuando
 * vuelva la señal). Varios toques seguidos sobre el mismo hábito se juntan
 * y llega solo el último.
 */
export function useTodayLogs(today: string, initial: LogLite[]) {
  const { enqueue } = useOffline();
  const [logs, setLogs] = useState<Record<string, LogLite>>(() =>
    Object.fromEntries(initial.filter((l) => l.date === today).map((l) => [l.habit_id, l])),
  );

  const setLog = useCallback(
    (habitId: string, change: LogChange, label: string) => {
      setLogs((prev) => {
        const next = { ...prev };
        if (change) next[habitId] = { habit_id: habitId, date: today, ...change };
        else delete next[habitId];
        return next;
      });
      enqueue(
        change
          ? { kind: "habit_log.set", habitId, date: today, status: change.status, value: change.value }
          : { kind: "habit_log.delete", habitId, date: today },
        label,
      );
    },
    [today, enqueue],
  );

  return { logs, setLog };
}
