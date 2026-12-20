"use client";

import { useState } from "react";
import { CalendarOff, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { NativeSelect } from "@/components/native-select";
import { EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { addDays, daysBetween, shortDayLabel } from "@/lib/dates";
import { createClient } from "@/lib/supabase/client";
import type { Pause } from "@/lib/supabase/types";

export function PausesManager({
  initialPauses,
  habits,
  today,
}: {
  initialPauses: Pause[];
  habits: { id: string; name: string }[];
  today: string;
}) {
  const [pauses, setPauses] = useState(initialPauses);
  const [form, setForm] = useState({ habit_id: "", start_date: today, end_date: addDays(today, 6), reason: "" });
  const [saving, setSaving] = useState(false);
  const habitName = new Map(habits.map((h) => [h.id, h.name]));

  async function create(e: React.FormEvent) {
    e.preventDefault();
    if (form.end_date < form.start_date) {
      toast.error("La fecha de fin tiene que ser igual o posterior al inicio.");
      return;
    }
    setSaving(true);
    const { data, error } = await createClient()
      .from("pauses")
      .insert({
        habit_id: form.habit_id || null,
        start_date: form.start_date,
        end_date: form.end_date,
        reason: form.reason.trim() || null,
      })
      .select()
      .single();
    setSaving(false);
    if (error) {
      toast.error("No se pudo crear la pausa.");
      return;
    }
    setPauses((list) => [data, ...list].sort((a, b) => b.start_date.localeCompare(a.start_date)));
    setForm((f) => ({ ...f, reason: "" }));
    toast.success("Pausa creada.");
  }

  async function remove(pause: Pause) {
    const snapshot = pauses;
    setPauses((list) => list.filter((p) => p.id !== pause.id));
    const { error } = await createClient().from("pauses").delete().eq("id", pause.id);
    if (error) {
      setPauses(snapshot);
      toast.error("No se pudo borrar la pausa.");
    }
  }

  const status = (p: Pause) =>
    p.end_date < today ? "Terminó" : p.start_date > today ? "Próxima" : "En curso";

  return (
    <div className="space-y-6">
      <form onSubmit={create} className="space-y-4 rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
        <div className="space-y-2">
          <Label htmlFor="p-habit">Qué se pausa</Label>
          <NativeSelect
            id="p-habit"
            value={form.habit_id}
            onChange={(e) => setForm({ ...form, habit_id: e.target.value })}
          >
            <option value="">Todos los hábitos</option>
            {habits.map((h) => (
              <option key={h.id} value={h.id}>
                {h.name}
              </option>
            ))}
          </NativeSelect>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label htmlFor="p-start">Desde</Label>
            <Input
              id="p-start"
              type="date"
              required
              value={form.start_date}
              onChange={(e) => setForm({ ...form, start_date: e.target.value })}
              className="h-11 rounded-xl text-base"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="p-end">Hasta (inclusive)</Label>
            <Input
              id="p-end"
              type="date"
              required
              value={form.end_date}
              onChange={(e) => setForm({ ...form, end_date: e.target.value })}
              className="h-11 rounded-xl text-base"
            />
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="p-reason">Motivo</Label>
          <Input
            id="p-reason"
            placeholder="Ej.: mudanza a Paraguay"
            value={form.reason}
            onChange={(e) => setForm({ ...form, reason: e.target.value })}
            className="h-11 rounded-xl text-base"
          />
        </div>
        <Button type="submit" disabled={saving} className="h-12 w-full rounded-xl text-base">
          {saving ? <Loader2 className="animate-spin" /> : <Plus />}
          Agregar pausa
        </Button>
      </form>

      {pauses.length === 0 ? (
        <EmptyState icon={<CalendarOff className="size-6" />} title="Sin pausas">
          Cuando cargues una, aparece acá.
        </EmptyState>
      ) : (
        <ul className="space-y-2">
          {pauses.map((p) => (
            <li
              key={p.id}
              className="flex items-center gap-3 rounded-2xl bg-card py-2.5 pr-2 pl-4 ring-1 ring-foreground/10"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">
                  {p.habit_id ? habitName.get(p.habit_id) ?? "Hábito archivado" : "Todos los hábitos"}
                </p>
                <p className="truncate text-xs text-muted-foreground">
                  {shortDayLabel(p.start_date)} → {shortDayLabel(p.end_date)} ·{" "}
                  {daysBetween(p.start_date, p.end_date) + 1} días · {status(p)}
                  {p.reason && ` · ${p.reason}`}
                </p>
              </div>
              <Button variant="ghost" size="icon-lg" aria-label="Borrar pausa" onClick={() => void remove(p)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
