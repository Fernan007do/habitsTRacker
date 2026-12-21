import { CircleAlert, CircleCheck, Clock, OctagonAlert } from "lucide-react";
import { HEALTH_LABEL, type ProjectHealth } from "@/lib/projects";
import { cn } from "@/lib/utils";

/** Semáforo: siempre ícono + texto, nunca solo color. */
const STYLE: Record<ProjectHealth, { className: string; icon: typeof Clock }> = {
  on_track: { className: "bg-emerald-500/15 text-emerald-500", icon: CircleCheck },
  behind: { className: "bg-amber-400/15 text-amber-500", icon: CircleAlert },
  overdue: { className: "bg-red-500/15 text-red-400", icon: OctagonAlert },
  done: { className: "bg-emerald-500/15 text-emerald-500", icon: CircleCheck },
  no_total: { className: "bg-foreground/5 text-muted-foreground", icon: Clock },
  no_deadline: { className: "bg-foreground/5 text-muted-foreground", icon: Clock },
};

export function HealthBadge({ health, className }: { health: ProjectHealth; className?: string }) {
  const { className: c, icon: Icon } = STYLE[health];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", c, className)}>
      <Icon className="size-3.5" />
      {HEALTH_LABEL[health]}
    </span>
  );
}
