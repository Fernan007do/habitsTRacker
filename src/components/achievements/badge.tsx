import { createElement } from "react";
import {
  Anvil,
  BookOpen,
  Brain,
  CalendarCheck,
  Crown,
  Dumbbell,
  Footprints,
  Guitar,
  Lock,
  Medal,
  MonitorOff,
  Mountain,
  NotebookPen,
  ShieldCheck,
  Sprout,
  Sun,
  TreeDeciduous,
  Trophy,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

const BADGE_ICONS: Record<string, LucideIcon> = {
  primer_paso: Footprints,
  dia_perfecto: Sun,
  primera_semana: BookOpen,
  semana_perfecta: CalendarCheck,
  constante: Dumbbell,
  siembra_constante: Sprout,
  sembrador: Wheat,
  melomano: Guitar,
  habito_de_hierro: Anvil,
  centenario: Crown,
  limpio_30: ShieldCheck,
  pantallas_a_raya: MonitorOff,
  proyecto_cumplido: Trophy,
  bitacora: NotebookPen,
  me_conozco: Brain,
  nivel_5: TreeDeciduous,
  nivel_10: Mountain,
};

export function badgeIcon(key: string): LucideIcon {
  return BADGE_ICONS[key] ?? Medal;
}

/** Medalla redonda: dorada si está ganada, apagada con candado si no. */
export function Badge({
  achievementKey,
  earned,
  size = 56,
  className,
}: {
  achievementKey: string;
  earned: boolean;
  size?: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center rounded-full",
        earned
          ? "bg-gradient-to-br from-amber-200 via-amber-400 to-orange-500 text-amber-950 shadow-[0_0_24px_-6px] shadow-amber-400/70"
          : "bg-foreground/8 text-muted-foreground/60 ring-1 ring-foreground/10",
        className,
      )}
      style={{ width: size, height: size }}
    >
      {createElement(badgeIcon(achievementKey), {
        style: { width: size * 0.45, height: size * 0.45 },
        strokeWidth: 2.2,
        "aria-hidden": true,
      })}
      {!earned && (
        <span className="absolute -right-0.5 -bottom-0.5 flex size-5 items-center justify-center rounded-full bg-background ring-1 ring-foreground/10">
          <Lock className="size-3" aria-hidden />
        </span>
      )}
    </span>
  );
}
