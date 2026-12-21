"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { Sparkles } from "lucide-react";
import { checkProgress } from "@/app/(app)/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { celebrate } from "@/lib/celebrate";
import { Badge } from "./badge";

export type Celebration =
  | { type: "achievement"; key: string; title: string; description: string }
  | { type: "level"; level: number; name: string };

const LEVEL_KEY = "habitos:nivel-festejado";
/** Espera tras el último registro antes de chequear (agrupa varios toques seguidos). */
const DEBOUNCE_MS = 1500;

const AchievementsContext = createContext<{ requestCheck: () => void }>({
  requestCheck: () => {},
});

/** Llamalo después de guardar algo que pueda desbloquear un logro o subir de nivel. */
export const useAchievements = () => useContext(AchievementsContext);

export function AchievementsProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const [queue, setQueue] = useState<Celebration[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const running = useRef(false);
  const again = useRef(false);

  const run = useCallback(async () => {
    if (running.current) {
      again.current = true;
      return;
    }
    running.current = true;
    // Si llega otro pedido mientras chequeamos, se repite una vez al terminar.
    do {
      again.current = false;
      try {
        const result = await checkProgress();
        const found: Celebration[] = result.newly.map((a) => ({
          type: "achievement",
          ...a,
        }));

        const stored = Number(localStorage.getItem(LEVEL_KEY) ?? "0");
        if (stored && result.level.level > stored)
          found.push({ type: "level", ...result.level });
        localStorage.setItem(LEVEL_KEY, String(result.level.level));

        if (found.length) setQueue((q) => [...q, ...found]);
      } catch {
        // Sin conexión o la sesión venció: se reintenta con el próximo registro.
      }
    } while (again.current);
    running.current = false;
  }, []);

  const requestCheck = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void run(), DEBOUNCE_MS);
  }, [run]);

  // Un chequeo al abrir la app: festeja lo que se haya ganado desde otro lado.
  useEffect(() => {
    const t = setTimeout(() => void run(), 1200);
    return () => clearTimeout(t);
  }, [run]);

  const current = queue[0] ?? null;

  useEffect(() => {
    if (current) void celebrate(null, "#FBBF24", true);
  }, [current]);

  return (
    <AchievementsContext.Provider value={{ requestCheck }}>
      {children}
      <CelebrationDialog
        current={current}
        hasMore={queue.length > 1}
        onNext={() => setQueue((q) => q.slice(1))}
      />
    </AchievementsContext.Provider>
  );
}

/** El festejo en sí: medalla (o nivel) que entra girando, rayos y confeti. */
export function CelebrationDialog({
  current,
  hasMore,
  onNext,
}: {
  current: Celebration | null;
  hasMore: boolean;
  onNext: () => void;
}) {
  return (
    <Dialog open={current !== null} onOpenChange={(open) => !open && onNext()}>
      {current && (
        <DialogContent
          key={
            current.type === "level" ? `nivel-${current.level}` : current.key
          }
          className="overflow-hidden text-center sm:max-w-sm"
          showCloseButton={false}
        >
          <div className="relative mx-auto mt-4 mb-2 flex size-40 items-center justify-center">
            <div
              aria-hidden
              className="animate-rays absolute inset-0 rounded-full opacity-60"
              style={{
                background:
                  "repeating-conic-gradient(from 0deg, rgb(251 191 36 / 0.35) 0deg 10deg, transparent 10deg 30deg)",
                maskImage:
                  "radial-gradient(circle, black 30%, transparent 70%)",
              }}
            />
            <div className="animate-badge-pop">
              {current.type === "achievement" ? (
                <Badge achievementKey={current.key} earned size={96} />
              ) : (
                <span className="flex size-24 flex-col items-center justify-center rounded-full bg-gradient-to-br from-amber-200 via-amber-400 to-orange-500 text-amber-950 shadow-[0_0_32px_-6px] shadow-amber-400/80">
                  <Sparkles className="size-5" aria-hidden />
                  <span className="text-3xl leading-none font-bold tabular-nums">
                    {current.level}
                  </span>
                </span>
              )}
            </div>
          </div>
          <div className="animate-rise-in space-y-2">
            <p className="text-xs font-semibold tracking-widest text-amber-400 uppercase">
              {current.type === "achievement"
                ? "¡Logro desbloqueado!"
                : "¡Subiste de nivel!"}
            </p>
            <DialogTitle className="text-2xl">
              {current.type === "achievement" ? current.title : current.name}
            </DialogTitle>
            <DialogDescription className="text-base">
              {current.type === "achievement"
                ? current.description
                : `Llegaste al nivel ${current.level}. Seguí así.`}
            </DialogDescription>
          </div>
          <Button
            className="animate-rise-in mt-4 h-12 w-full rounded-xl text-base"
            onClick={onNext}
          >
            {hasMore ? "Siguiente" : "¡Vamos!"}
          </Button>
        </DialogContent>
      )}
    </Dialog>
  );
}
