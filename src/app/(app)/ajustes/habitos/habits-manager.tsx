"use client";

import { useState } from "react";
import { Archive, ArchiveRestore, ChevronDown, ChevronUp, ListChecks, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { describeTarget, type HabitPayload } from "@/lib/habit-form";
import { IconByName } from "@/components/icon-by-name";
import { createClient } from "@/lib/supabase/client";
import type { Category, Habit } from "@/lib/supabase/types";
import { HabitFormDialog } from "./habit-form-dialog";

type Editing = { mode: "create" } | { mode: "edit"; habit: Habit } | null;

export function HabitsManager({
  initialHabits,
  categories,
}: {
  initialHabits: Habit[];
  categories: Category[];
}) {
  const [habits, setHabits] = useState(initialHabits);
  const [editing, setEditing] = useState<Editing>(null);
  const [showArchived, setShowArchived] = useState(false);

  const active = habits
    .filter((h) => !h.archived_at)
    .sort((a, b) => a.sort_order - b.sort_order);
  const archived = habits.filter((h) => h.archived_at);
  const categoryById = new Map(categories.map((c) => [c.id, c]));

  /** Aplica un cambio local al toque y lo guarda; si falla, vuelve atrás. */
  async function optimistic(
    apply: (list: Habit[]) => Habit[],
    save: () => PromiseLike<{ error: unknown }>,
    errorMsg: string,
  ) {
    const snapshot = habits;
    setHabits(apply);
    const { error } = await save();
    if (error) {
      setHabits(snapshot);
      toast.error(errorMsg);
      return false;
    }
    return true;
  }

  async function move(index: number, dir: -1 | 1) {
    const a = active[index];
    const b = active[index + dir];
    if (!a || !b) return;
    // Si había órdenes repetidos, se normalizan a posiciones distintas.
    const aOrder = b.sort_order === a.sort_order ? a.sort_order + dir : b.sort_order;
    const bOrder = a.sort_order;
    const supabase = createClient();
    await optimistic(
      (list) =>
        list.map((h) =>
          h.id === a.id ? { ...h, sort_order: aOrder } : h.id === b.id ? { ...h, sort_order: bOrder } : h,
        ),
      async () => {
        const [r1, r2] = await Promise.all([
          supabase.from("habits").update({ sort_order: aOrder }).eq("id", a.id),
          supabase.from("habits").update({ sort_order: bOrder }).eq("id", b.id),
        ]);
        return { error: r1.error ?? r2.error };
      },
      "No se pudo reordenar.",
    );
  }

  async function setArchived(habit: Habit, archive: boolean) {
    const patch = archive
      ? { archived_at: new Date().toISOString(), active: false }
      : { archived_at: null, active: true };
    const ok = await optimistic(
      (list) => list.map((h) => (h.id === habit.id ? { ...h, ...patch } : h)),
      () => createClient().from("habits").update(patch).eq("id", habit.id),
      archive ? "No se pudo archivar." : "No se pudo restaurar.",
    );
    if (ok && archive) {
      toast(`"${habit.name}" archivado.`, {
        action: { label: "Deshacer", onClick: () => void setArchived({ ...habit, ...patch }, false) },
      });
    }
  }

  async function save(payload: HabitPayload) {
    const supabase = createClient();
    if (editing?.mode === "edit") {
      const { data, error } = await supabase
        .from("habits")
        .update(payload)
        .eq("id", editing.habit.id)
        .select()
        .single();
      if (error) {
        toast.error("No se pudo guardar el hábito.");
        return false;
      }
      setHabits((list) => list.map((h) => (h.id === data.id ? data : h)));
      toast.success("Hábito actualizado.");
    } else {
      const maxOrder = Math.max(0, ...habits.map((h) => h.sort_order));
      const { data, error } = await supabase
        .from("habits")
        .insert({ ...payload, sort_order: maxOrder + 10 })
        .select()
        .single();
      if (error) {
        toast.error("No se pudo crear el hábito.");
        return false;
      }
      setHabits((list) => [...list, data]);
      toast.success("Hábito creado.");
    }
    setEditing(null);
    return true;
  }

  return (
    <div className="space-y-6">
      <Button className="h-12 w-full rounded-2xl text-base" onClick={() => setEditing({ mode: "create" })}>
        <Plus className="size-5" />
        Nuevo hábito
      </Button>

      {active.length === 0 ? (
        <EmptyState icon={<ListChecks className="size-6" />} title="No hay hábitos activos">
          Creá uno con el botón de arriba.
        </EmptyState>
      ) : (
        <ul className="space-y-2">
          {active.map((habit, i) => {
            const category = categoryById.get(habit.category_id);
            const color = category?.color ?? "#888";
            return (
              <li
                key={habit.id}
                className="flex items-center gap-2 rounded-2xl bg-card py-2 pr-2 pl-3 ring-1 ring-foreground/10"
              >
                <span
                  className="flex size-10 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `color-mix(in oklch, ${color} 18%, transparent)`, color }}
                >
                  <IconByName name={habit.icon} className="size-5" />
                </span>
                <button
                  type="button"
                  onClick={() => setEditing({ mode: "edit", habit })}
                  className="min-w-0 flex-1 py-1 text-left"
                >
                  <span className="block truncate font-medium">{habit.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {category?.name} · {describeTarget(habit)}
                    {habit.time_of_day && ` · ${habit.time_of_day.slice(0, 5)}`}
                  </span>
                </button>
                <div className="flex shrink-0 items-center">
                  <Button variant="ghost" size="icon-lg" aria-label="Subir" disabled={i === 0} onClick={() => void move(i, -1)}>
                    <ChevronUp />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon-lg"
                    aria-label="Bajar"
                    disabled={i === active.length - 1}
                    onClick={() => void move(i, 1)}
                  >
                    <ChevronDown />
                  </Button>
                  <Button variant="ghost" size="icon-lg" aria-label="Editar" className="hidden sm:inline-flex" onClick={() => setEditing({ mode: "edit", habit })}>
                    <Pencil />
                  </Button>
                  <Button variant="ghost" size="icon-lg" aria-label="Archivar" onClick={() => void setArchived(habit, true)}>
                    <Archive />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {archived.length > 0 && (
        <section>
          <button
            type="button"
            onClick={() => setShowArchived((s) => !s)}
            className="flex h-11 items-center gap-1 px-1 text-sm text-muted-foreground"
          >
            {showArchived ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            Archivados ({archived.length})
          </button>
          {showArchived && (
            <ul className="mt-2 space-y-2">
              {archived.map((habit) => (
                <li
                  key={habit.id}
                  className="flex items-center gap-3 rounded-2xl bg-card/60 py-2 pr-2 pl-4 ring-1 ring-foreground/5"
                >
                  <span className="min-w-0 flex-1 truncate text-muted-foreground">{habit.name}</span>
                  <Button variant="ghost" className="h-10" onClick={() => void setArchived(habit, false)}>
                    <ArchiveRestore />
                    Restaurar
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <HabitFormDialog
        key={editing?.mode === "edit" ? editing.habit.id : editing?.mode ?? "closed"}
        open={editing !== null}
        habit={editing?.mode === "edit" ? editing.habit : null}
        categories={categories}
        onClose={() => setEditing(null)}
        onSave={save}
      />
    </div>
  );
}
