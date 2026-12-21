"use client";

import Link from "next/link";
import { CloudOff, RefreshCw } from "lucide-react";
import { useOffline } from "./offline-provider";

const changes = (n: number) => (n === 1 ? "1 cambio pendiente" : `${n} cambios pendientes`);

/** Línea discreta arriba: "Sin conexión · 3 cambios pendientes". Nada si todo está al día. */
export function OfflineIndicator() {
  const { state } = useOffline();
  const { pending, syncing, online, blocked } = state;
  if (online && pending === 0) return null;

  let text: React.ReactNode;
  let icon = <CloudOff className="size-3.5" aria-hidden />;
  if (!online) {
    text = pending ? `Sin conexión · ${changes(pending)}` : "Sin conexión";
  } else if (blocked === "auth") {
    text = (
      <>
        {changes(pending)} ·{" "}
        <Link href="/login" className="underline underline-offset-2">
          volvé a iniciar sesión
        </Link>
      </>
    );
  } else if (blocked === "outdated") {
    text = `${changes(pending)} · falta correr la migración 0006 (ver README)`;
  } else {
    icon = <RefreshCw className={syncing ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden />;
    text = syncing ? `Sincronizando · ${changes(pending)}` : changes(pending);
  }

  return (
    <div className="pointer-events-none sticky top-[max(0.5rem,env(safe-area-inset-top))] z-30 -mt-2 mb-3 flex justify-center">
      <p
        role="status"
        className="pointer-events-auto flex items-center gap-1.5 rounded-full bg-card/95 px-3 py-1.5 text-xs text-muted-foreground shadow-sm ring-1 ring-foreground/10 backdrop-blur"
      >
        {icon}
        {text}
      </p>
    </div>
  );
}
