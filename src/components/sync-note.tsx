import Link from "next/link";
import { CalendarSync } from "lucide-react";
import type { SyncStatus } from "@/lib/calendar-status";

/** Línea chica: "Calendario · última sincronización: hoy 04:07" (o el error). */
export function SyncNote({
  status,
  linkToSettings = false,
}: {
  status: SyncStatus;
  linkToSettings?: boolean;
}) {
  if (!status.configured || !status.ready) return null;
  const body = status.lastFailure ? (
    <span className="text-red-500 dark:text-red-400">
      Falló la sincronización ({status.lastFailure.when}):{" "}
      {status.lastFailure.error}
    </span>
  ) : (
    <span>Última sincronización: {status.lastOk ?? "todavía ninguna"}</span>
  );
  return (
    <p className="flex items-start justify-center gap-1.5 text-xs text-muted-foreground">
      <CalendarSync
        className="mt-px size-3.5 shrink-0"
        aria-label="Calendario"
      />
      {linkToSettings ? (
        <Link href="/ajustes" className="underline-offset-4 hover:underline">
          {body}
        </Link>
      ) : (
        body
      )}
    </p>
  );
}
