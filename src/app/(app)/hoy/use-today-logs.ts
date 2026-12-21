"use client";

import { useAchievements } from "@/components/achievements/achievements-provider";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import type { LogLite } from "@/lib/habits";
import type { LogStatus } from "@/lib/supabase/types";

export type LogChange = { status: LogStatus; value: number | null } | null;

/**
 * Registros de HOY con actualización optimista:
 * la UI cambia al instante y la escritura va en segundo plano.
 * Las escrituras de un mismo hábito se encolan para que no lleguen
 * desordenadas (importante al tocar "+15 min" varias veces seguidas).
 * Si una falla, se vuelve a leer el valor real de la base y se avisa.
 */
export function useTodayLogs(today: string, initial: LogLite[]) {
  const [logs, setLogs] = useState<Record<string, LogLite>>(() =>
    Object.fromEntries(initial.filter((l) => l.date === today).map((l) => [l.habit_id, l])),
  );
  const queues = useRef(new Map<string, Promise<void>>());
  const { requestCheck } = useAchievements();

  const resync = useCallback(
    async (habitId: string) => {
      const { data } = await createClient()
        .from("habit_logs")
        .select("habit_id, date, status, value")
        .eq("habit_id", habitId)
        .eq("date", today)
        .maybeSingle();
      setLogs((prev) => {
        const next = { ...prev };
        if (data) next[habitId] = data;
        else delete next[habitId];
        return next;
      });
    },
    [today],
  );

  const setLog = useCallback(
    (habitId: string, change: LogChange) => {
      setLogs((prev) => {
        const next = { ...prev };
        if (change) next[habitId] = { habit_id: habitId, date: today, ...change };
        else delete next[habitId];
        return next;
      });

      const write = async () => {
        const supabase = createClient();
        const { error } = change
          ? await supabase.from("habit_logs").upsert(
              {
                habit_id: habitId,
                date: today,
                status: change.status,
                value: change.value,
                source: "manual",
              },
              { onConflict: "habit_id,date" },
            )
          : await supabase.from("habit_logs").delete().eq("habit_id", habitId).eq("date", today);

        if (error) {
          toast.error("No se pudo guardar. Revisá la conexión.");
          await resync(habitId);
        } else {
          requestCheck();
        }
      };

      const previous = queues.current.get(habitId) ?? Promise.resolve();
      const current = previous.then(write, write);
      queues.current.set(habitId, current);
    },
    [today, resync, requestCheck],
  );

  return { logs, setLog };
}
