/** Proyectos con fecha límite: avance, días restantes, ritmo necesario y semáforo. Puro. */
import { daysBetween, type ISODate } from "./dates";
import type { Project } from "./supabase/types";

export type ProjectHealth = "on_track" | "behind" | "overdue" | "done" | "no_total" | "no_deadline";

export type ProjectPace = {
  done: number;
  total: number | null;
  remaining: number | null;
  /** 0 a 1 */
  progress: number | null;
  /** Días que quedan contando hoy (el día de la fecha límite cuenta). Negativo si venció. */
  daysLeft: number | null;
  /** Unidades por día necesarias para llegar, o null si no aplica. */
  perDay: number | null;
  /** Lo que "debería" llevar hoy si avanzara parejo desde el inicio. */
  expectedByToday: number | null;
  health: ProjectHealth;
};

type PaceInput = Pick<Project, "start_date" | "deadline" | "total_units" | "status">;

export function projectPace(project: PaceInput, doneUnits: number, today: ISODate): ProjectPace {
  const total = project.total_units != null ? Number(project.total_units) : null;
  const done = Math.round(doneUnits * 100) / 100;
  const remaining = total === null ? null : Math.max(0, Math.round((total - done) * 100) / 100);
  const progress = total ? Math.min(1, done / total) : null;
  const daysLeft = project.deadline ? daysBetween(today, project.deadline) + 1 : null;

  const base = { done, total, remaining, progress, daysLeft };

  if (project.status === "done" || (total !== null && done >= total)) {
    return { ...base, perDay: null, expectedByToday: null, health: "done" };
  }
  if (total === null) return { ...base, perDay: null, expectedByToday: null, health: "no_total" };
  if (!project.deadline || daysLeft === null) {
    return { ...base, perDay: null, expectedByToday: null, health: "no_deadline" };
  }
  if (daysLeft <= 0) {
    return { ...base, perDay: remaining, expectedByToday: total, health: "overdue" };
  }

  const perDay = Math.ceil((remaining! / daysLeft) * 100) / 100;

  // Avance esperado lineal: al final de ayer se "debería" llevar esta fracción.
  const totalDays = daysBetween(project.start_date, project.deadline) + 1;
  const elapsed = Math.min(totalDays, Math.max(0, daysBetween(project.start_date, today)));
  const expectedByToday = totalDays > 0 ? Math.round(((total * elapsed) / totalDays) * 100) / 100 : 0;

  return {
    ...base,
    perDay,
    expectedByToday,
    health: done + 1e-9 >= expectedByToday ? "on_track" : "behind",
  };
}

/** ¿Va en el banner de Hoy? Vence en menos de 7 días, o viene atrasado o vencido. */
export function needsAttention(p: ProjectPace): boolean {
  if (p.health === "done" || p.health === "no_deadline") return false;
  if (p.health === "behind" || p.health === "overdue") return true;
  return p.daysLeft !== null && p.daysLeft <= 7;
}

export const HEALTH_LABEL: Record<ProjectHealth, string> = {
  on_track: "En tiempo",
  behind: "Atrasado",
  overdue: "Vencido",
  done: "Cumplido",
  no_total: "Falta el total",
  no_deadline: "Sin fecha límite",
};

const nf = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 });
export const formatUnits = (n: number, unit: string | null) => `${nf.format(n)}${unit ? ` ${unit}` : ""}`;

/** "Te faltan 1800 m² en 6 días → 300 m²/día" */
export function paceSentence(p: ProjectPace, unit: string | null): string | null {
  if (p.remaining === null || p.daysLeft === null) return null;
  if (p.health === "done") return "¡Listo!";
  if (p.health === "overdue") {
    return `Venció hace ${-p.daysLeft + 1 === 1 ? "1 día" : `${-p.daysLeft + 1} días`} · faltan ${formatUnits(p.remaining, unit)}`;
  }
  const days = p.daysLeft === 1 ? "hoy" : `en ${p.daysLeft} días`;
  return `Te faltan ${formatUnits(p.remaining, unit)} ${days} → ${formatUnits(p.perDay!, unit)}/día`;
}
