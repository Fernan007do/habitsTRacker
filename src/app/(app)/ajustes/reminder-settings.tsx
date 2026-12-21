"use client";

import { useEffect, useState } from "react";
import { BellRing, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
  deletePushSubscription,
  savePushSubscription,
  sendTestPush,
} from "../push-actions";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

function urlBase64ToUint8Array(base64: string) {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

type Support =
  "checking" | "ok" | "ios-not-installed" | "unsupported" | "not-configured";

export function ReminderSettings() {
  const [support, setSupport] = useState<Support>("checking");
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void (async () => {
      const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
      const standalone = window.matchMedia(
        "(display-mode: standalone)",
      ).matches;
      let next: Support = "ok";
      if (!VAPID_PUBLIC_KEY) next = "not-configured";
      else if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
        next = isIOS && !standalone ? "ios-not-installed" : "unsupported";
      } else {
        const reg = await navigator.serviceWorker.ready;
        setEnabled(
          Boolean(await reg.pushManager.getSubscription()) &&
            Notification.permission === "granted",
        );
      }
      setSupport(next);
    })();
  }, []);

  async function toggle(on: boolean) {
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready;
      if (on) {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          toast.error(
            "Sin permiso para notificaciones. Activalo en los ajustes del navegador.",
          );
          return;
        }
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
        });
        await savePushSubscription(JSON.parse(JSON.stringify(sub)));
        setEnabled(true);
        toast.success("Listo: te aviso a las 21:00 si te falta algo.");
      } else {
        const sub = await reg.pushManager.getSubscription();
        if (sub) {
          await deletePushSubscription(sub.endpoint);
          await sub.unsubscribe();
        }
        setEnabled(false);
        toast("Recordatorio desactivado en este dispositivo.");
      }
    } catch {
      toast.error("No se pudo cambiar el recordatorio.");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    try {
      const r = await sendTestPush();
      if (r.ok) toast.success(r.message);
      else toast.error(r.message);
    } finally {
      setBusy(false);
    }
  }

  const note: Record<Exclude<Support, "ok">, string> = {
    checking: "Revisando…",
    "ios-not-installed":
      "En iPhone, primero instalá la app (Compartir → Agregar a inicio) y abrila desde el ícono.",
    unsupported: "Este navegador no permite notificaciones.",
    "not-configured":
      "Faltan las claves de notificaciones en el servidor (ver README, paso 6).",
  };

  return (
    <section className="overflow-hidden rounded-2xl bg-card ring-1 ring-foreground/10">
      <div className="flex min-h-16 items-center gap-3 px-4 py-3">
        <BellRing className="size-5 shrink-0 text-muted-foreground" />
        <label htmlFor="reminder" className="min-w-0 flex-1">
          <span className="block font-medium">Recordatorio a las 21:00</span>
          <span className="block text-xs text-muted-foreground">
            {support === "ok"
              ? "Solo si te falta algo de hoy. Se activa en cada dispositivo."
              : note[support]}
          </span>
        </label>
        {busy ? (
          <Loader2 className="size-5 animate-spin text-muted-foreground" />
        ) : (
          <Switch
            id="reminder"
            checked={enabled}
            disabled={support !== "ok"}
            onCheckedChange={(v) => void toggle(v)}
          />
        )}
      </div>
      {enabled && (
        <div className="px-4 pb-4">
          <Button
            variant="ghost"
            className="h-11 w-full rounded-xl"
            disabled={busy}
            onClick={() => void test()}
          >
            Mandarme una de prueba
          </Button>
        </div>
      )}
    </section>
  );
}
