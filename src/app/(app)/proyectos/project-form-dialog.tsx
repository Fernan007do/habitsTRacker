"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { endOfMonth } from "@/lib/dates";
import type { Project } from "@/lib/supabase/types";

export type ProjectPayload = Pick<
  Project,
  "name" | "description" | "total_units" | "unit_label" | "start_date" | "deadline"
>;

export function ProjectFormDialog({
  open,
  project,
  today,
  onClose,
  onSave,
}: {
  open: boolean;
  project: Project | null;
  today: string;
  onClose: () => void;
  onSave: (payload: ProjectPayload) => Promise<boolean>;
}) {
  const [v, setV] = useState({
    name: project?.name ?? "",
    description: project?.description ?? "",
    total: project?.total_units?.toString() ?? "",
    unit: project?.unit_label ?? "",
    start: project?.start_date ?? today,
    deadline: project?.deadline ?? endOfMonth(today),
  });
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const name = v.name.trim();
    if (!name) return setError("Poné un nombre.");
    const totalRaw = v.total.trim().replace(",", ".");
    const total = totalRaw === "" ? null : Number(totalRaw);
    if (total !== null && (!Number.isFinite(total) || total <= 0)) {
      return setError("El total tiene que ser un número mayor a 0 (o dejalo vacío por ahora).");
    }
    if (v.deadline && v.deadline < v.start) return setError("La fecha límite no puede ser antes del inicio.");
    setError(null);
    setSaving(true);
    await onSave({
      name,
      description: v.description.trim() || null,
      total_units: total,
      unit_label: v.unit.trim() || null,
      start_date: v.start,
      deadline: v.deadline || null,
    });
    setSaving(false);
  }

  const field = "h-11 rounded-xl text-base";

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{project ? "Editar proyecto" : "Nuevo proyecto"}</DialogTitle>
        </DialogHeader>
        <form id="project-form" onSubmit={submit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="pr-name">Nombre</Label>
            <Input id="pr-name" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} className={field} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="pr-total">Total</Label>
              <Input
                id="pr-total"
                inputMode="decimal"
                placeholder="Ej.: 5000"
                value={v.total}
                onChange={(e) => setV({ ...v, total: e.target.value })}
                className={field}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pr-unit">Unidad</Label>
              <Input
                id="pr-unit"
                placeholder="m², territorios…"
                value={v.unit}
                onChange={(e) => setV({ ...v, unit: e.target.value })}
                className={field}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="pr-start">Inicio</Label>
              <Input id="pr-start" type="date" value={v.start} onChange={(e) => setV({ ...v, start: e.target.value })} className={field} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pr-deadline">Fecha límite</Label>
              <Input
                id="pr-deadline"
                type="date"
                value={v.deadline}
                onChange={(e) => setV({ ...v, deadline: e.target.value })}
                className={field}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="pr-desc">Descripción</Label>
            <Textarea
              id="pr-desc"
              value={v.description}
              onChange={(e) => setV({ ...v, description: e.target.value })}
              className="min-h-16 rounded-xl text-base"
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </form>
        <DialogFooter>
          <Button variant="ghost" className="h-11 rounded-xl" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" form="project-form" disabled={saving} className="h-11 rounded-xl px-6">
            {saving ? <Loader2 className="animate-spin" /> : "Guardar"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
