"use client";

import { useState } from "react";
import { Archive, CheckCheck, History, Loader2, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { HealthBadge } from "@/components/project-health";
import { ProgressBar } from "@/components/progress-ring";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { shortDayLabel } from "@/lib/dates";
import { formatUnits, paceSentence, type ProjectPace } from "@/lib/projects";
import type { Project, ProjectProgress } from "@/lib/supabase/types";

const BAR_COLOR = { on_track: "#22c55e", behind: "#f59e0b", overdue: "#ef4444", done: "#22c55e", no_total: "#888", no_deadline: "#888" };

export function ProjectCard({
  project,
  pace,
  history,
  onAdd,
  onRemoveProgress,
  onEdit,
  onComplete,
  onArchive,
}: {
  project: Project;
  pace: ProjectPace;
  history: ProjectProgress[];
  onAdd: (units: number, note: string | null) => Promise<boolean>;
  onRemoveProgress: (row: ProjectProgress) => void;
  onEdit: () => void;
  onComplete: () => void;
  onArchive: () => void;
}) {
  const [units, setUnits] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const unit = project.unit_label;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const n = Number(units.replace(",", "."));
    if (!Number.isFinite(n) || n === 0) {
      toast.error("Ingresá cuántas unidades sumás.");
      return;
    }
    setSaving(true);
    const ok = await onAdd(n, note.trim() || null);
    setSaving(false);
    if (ok) {
      setUnits("");
      setNote("");
    }
  }

  const daysText =
    pace.daysLeft === null
      ? "Sin fecha límite"
      : pace.daysLeft <= 0
        ? "Vencido"
        : pace.daysLeft === 1
          ? "Vence hoy"
          : `${pace.daysLeft} días restantes`;

  return (
    <article className="space-y-4 rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
      <header className="flex items-start gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <h2 className="truncate font-semibold">{project.name}</h2>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <HealthBadge health={pace.health} />
            <span>{daysText}</span>
            {project.deadline && <span>· vence el {shortDayLabel(project.deadline)}</span>}
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-lg" aria-label="Opciones" />}>
            <MoreHorizontal />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={onEdit}>
              <Pencil /> Editar
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onComplete}>
              <CheckCheck /> Marcar cumplido
            </DropdownMenuItem>
            <DropdownMenuItem onClick={onArchive}>
              <Archive /> Archivar
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </header>

      {project.description && <p className="text-sm text-muted-foreground">{project.description}</p>}

      {pace.total !== null ? (
        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between text-sm tabular-nums">
            <span>
              <span className="font-semibold">{formatUnits(pace.done, null)}</span>
              <span className="text-muted-foreground"> / {formatUnits(pace.total, unit)}</span>
            </span>
            <span className="font-semibold">{Math.round((pace.progress ?? 0) * 100)}%</span>
          </div>
          <ProgressBar value={pace.progress ?? 0} color={BAR_COLOR[pace.health]} />
          {paceSentence(pace, unit) && (
            <p className="pt-1 text-sm font-medium tabular-nums">{paceSentence(pace, unit)}</p>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={onEdit}
          className="w-full rounded-xl bg-foreground/5 px-3 py-3 text-left text-sm text-muted-foreground"
        >
          Llevás {formatUnits(pace.done, unit)}. <span className="text-foreground underline underline-offset-4">Definí el total</span>{" "}
          para ver el porcentaje y el ritmo necesario.
        </button>
      )}

      <form onSubmit={submit} className="space-y-2">
        <div className="flex gap-2">
          <div className="relative w-36 shrink-0">
            <Input
              aria-label={`Unidades a sumar (${unit ?? "unidades"})`}
              inputMode="decimal"
              placeholder="+ 0"
              value={units}
              onChange={(e) => setUnits(e.target.value)}
              className="h-12 rounded-xl pr-14 text-base"
            />
            {unit && (
              <span className="pointer-events-none absolute top-1/2 right-3 max-w-12 -translate-y-1/2 truncate text-xs text-muted-foreground">
                {unit}
              </span>
            )}
          </div>
          <Input
            aria-label="Nota"
            placeholder="Nota (opcional)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="h-12 min-w-0 rounded-xl text-base"
          />
        </div>
        <Button type="submit" disabled={saving} variant="secondary" className="h-12 w-full rounded-xl text-base">
          {saving ? <Loader2 className="animate-spin" /> : "Sumar avance"}
        </Button>
      </form>

      {history.length > 0 && (
        <div>
          <button
            type="button"
            onClick={() => setShowHistory((s) => !s)}
            className="flex h-9 items-center gap-1.5 text-xs text-muted-foreground"
          >
            <History className="size-3.5" />
            {showHistory ? "Ocultar historial" : `Historial (${history.length})`}
          </button>
          {showHistory && (
            <ul className="mt-1 divide-y divide-border">
              {history.map((r) => (
                <li key={r.id} className="flex items-center gap-3 py-2 text-sm">
                  <span className="w-12 shrink-0 text-xs text-muted-foreground tabular-nums">{shortDayLabel(r.date)}</span>
                  <span className="shrink-0 font-medium tabular-nums">
                    {Number(r.units_done) > 0 ? "+" : ""}
                    {formatUnits(Number(r.units_done), unit)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">{r.note}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Borrar este avance"
                    onClick={() => onRemoveProgress(r)}
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </article>
  );
}
