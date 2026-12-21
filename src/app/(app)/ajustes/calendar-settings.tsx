"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarSync, Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { SyncStatus } from "@/lib/calendar-status";
import { syncNow } from "../calendar-actions";

export function CalendarSettings({
  initialStatus,
}: {
  initialStatus: SyncStatus;
}) {
  const router = useRouter();
  const [status, setStatus] = useState(initialStatus);
  const [syncing, setSyncing] = useState(false);

  async function onSync() {
    setSyncing(true);
    try {
      const r = await syncNow();
      setStatus(r.status);
      if (r.ok) toast.success(r.message);
      else toast.error(r.message);
      router.refresh();
    } catch {
      toast.error("No se pudo sincronizar. Revisá la conexión.");
    } finally {
      setSyncing(false);
    }
  }

  const detail = !status.configured ? (
    <>
      Falta configurar la dirección del calendario en el servidor (ver README,
      paso 5).
    </>
  ) : !status.ready ? (
    <>Falta correr la migración 0005 en Supabase (ver README).</>
  ) : (
    <>
      Última sincronización:{" "}
      <span className="text-foreground">
        {status.lastOk ?? "todavía ninguna"}
      </span>
      {status.lastFailure && (
        <span className="mt-1 block text-red-500 dark:text-red-400">
          Falló {status.lastFailure.when}: {status.lastFailure.error}
        </span>
      )}
    </>
  );

  return (
    <section className="overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
      <div className="flex items-start gap-3 px-4 py-3">
        <CalendarSync className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1">
          <p className="font-medium">Google Calendar</p>
          <p className="text-xs text-muted-foreground">
            Se sincroniza solo todos los días a las 4 de la mañana. Si cambiás
            el calendario, tocá Sincronizar.
          </p>
          <p className="mt-2 text-xs text-muted-foreground">{detail}</p>
        </div>
      </div>
      <div className="px-4 pb-4">
        <Button
          variant="secondary"
          className="h-12 w-full rounded-xl text-base"
          disabled={syncing || !status.configured || !status.ready}
          onClick={() => void onSync()}
        >
          {syncing ? <Loader2 className="animate-spin" /> : <RefreshCw />}
          {syncing ? "Sincronizando…" : "Sincronizar"}
        </Button>
      </div>
    </section>
  );
}
