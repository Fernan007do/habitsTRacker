"use client";

import { useEffect, useState } from "react";
import { Download, Share } from "lucide-react";
import { Button } from "@/components/ui/button";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
};

/** Cómo instalar la app. Se oculta si ya la abriste instalada. */
export function InstallCard() {
  const [mode, setMode] = useState<"hidden" | "ios" | "other">("hidden");
  const [prompt, setPrompt] = useState<InstallEvent | null>(null);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) return;
    // Detección del navegador después de montar (no existe en el servidor).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setMode(/iPad|iPhone|iPod/.test(navigator.userAgent) ? "ios" : "other");
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallEvent);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (mode === "hidden") return null;

  return (
    <section className="space-y-3 rounded-2xl bg-card px-4 py-4 ring-1 ring-foreground/10">
      <div className="flex items-start gap-3">
        <Download className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
        <div>
          <p className="font-medium">Instalá la app</p>
          <p className="text-xs text-muted-foreground">
            {mode === "ios" ? (
              <>
                En Safari tocá{" "}
                <Share
                  className="inline size-3.5 align-text-bottom"
                  aria-label="Compartir"
                />{" "}
                y después «Agregar a inicio». Se abre a pantalla completa, como
                una app.
              </>
            ) : (
              <>
                En Chrome: menú ⋮ → «Instalar app» (o «Agregar a la pantalla
                principal»).
              </>
            )}
          </p>
        </div>
      </div>
      {prompt && (
        <Button
          className="h-12 w-full rounded-xl text-base"
          onClick={() => {
            void prompt.prompt();
            setPrompt(null);
          }}
        >
          Instalar
        </Button>
      )}
    </section>
  );
}
