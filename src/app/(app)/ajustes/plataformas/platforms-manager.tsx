"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createClient } from "@/lib/supabase/client";
import type { Platform } from "@/lib/supabase/types";

export function PlatformsManager({ initial }: { initial: Platform[] }) {
  const [platforms, setPlatforms] = useState(initial);
  const [newName, setNewName] = useState("");
  const [toDelete, setToDelete] = useState<Platform | null>(null);

  async function update(p: Platform, patch: Partial<Pick<Platform, "name" | "daily_limit_minutes">>) {
    const snapshot = platforms;
    setPlatforms((list) => list.map((x) => (x.id === p.id ? { ...x, ...patch } : x)));
    const { error } = await createClient().from("platforms").update(patch).eq("id", p.id);
    if (error) {
      setPlatforms(snapshot);
      toast.error("No se pudo guardar.");
    }
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    const sort = Math.max(0, ...platforms.map((p) => p.sort_order)) + 10;
    const { data, error } = await createClient()
      .from("platforms")
      .insert({ name, daily_limit_minutes: 30, sort_order: sort })
      .select()
      .single();
    if (error) return void toast.error("No se pudo agregar.");
    setPlatforms((list) => [...list, data]);
    setNewName("");
  }

  async function remove(p: Platform) {
    const snapshot = platforms;
    setPlatforms((list) => list.filter((x) => x.id !== p.id));
    const { error } = await createClient().from("platforms").delete().eq("id", p.id);
    if (error) {
      setPlatforms(snapshot);
      toast.error("No se pudo borrar.");
    }
  }

  return (
    <div className="space-y-6">
      <ul className="space-y-2">
        {platforms.map((p) => (
          <li key={p.id} className="flex items-center gap-2 rounded-2xl bg-card py-2 pr-2 pl-3 ring-1 ring-foreground/10">
            <Input
              aria-label="Nombre"
              defaultValue={p.name}
              onBlur={(e) => {
                const name = e.target.value.trim();
                if (name && name !== p.name) void update(p, { name });
              }}
              className="h-11 min-w-0 flex-1 rounded-xl border-transparent bg-transparent text-base dark:bg-transparent"
            />
            <div className="relative w-28 shrink-0">
              <Input
                aria-label={`Límite diario de ${p.name}`}
                inputMode="numeric"
                placeholder="sin límite"
                defaultValue={p.daily_limit_minutes ?? ""}
                onBlur={(e) => {
                  const raw = e.target.value.trim();
                  const limit = raw === "" ? null : Math.round(Number(raw));
                  if (limit !== null && (!Number.isFinite(limit) || limit < 0)) {
                    toast.error("El límite tiene que ser un número de minutos.");
                    return;
                  }
                  if (limit !== p.daily_limit_minutes) void update(p, { daily_limit_minutes: limit });
                }}
                className="h-11 rounded-xl pr-11 text-right text-base"
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground">
                min
              </span>
            </div>
            <Button variant="ghost" size="icon-lg" aria-label={`Borrar ${p.name}`} onClick={() => setToDelete(p)}>
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>

      <form onSubmit={add} className="flex gap-2">
        <Input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Nueva plataforma"
          className="h-12 rounded-xl text-base"
        />
        <Button type="submit" className="h-12 rounded-xl px-4">
          <Plus />
          Agregar
        </Button>
      </form>

      <AlertDialog open={toDelete !== null} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Borrar {toDelete?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              También se borra todo el tiempo de pantalla que cargaste para esta plataforma. No se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (toDelete) void remove(toDelete);
                setToDelete(null);
              }}
            >
              Borrar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
