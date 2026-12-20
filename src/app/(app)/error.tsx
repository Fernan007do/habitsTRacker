"use client";

import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border border-border px-6 py-14 text-center">
      <TriangleAlert className="size-8 text-amber-400" />
      <div className="space-y-1">
        <p className="font-medium">Algo salió mal</p>
        <p className="text-sm text-muted-foreground">
          {error.message.startsWith("No se pudieron")
            ? error.message
            : "No pudimos cargar esta pantalla. Revisá tu conexión."}
        </p>
      </div>
      <Button onClick={() => retry()} className="h-11 rounded-xl px-6">
        Reintentar
      </Button>
    </div>
  );
}
