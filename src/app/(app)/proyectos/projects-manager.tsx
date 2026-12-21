"use client";

import { useAchievements } from "@/components/achievements/achievements-provider";
import { useState } from "react";
import { ChevronDown, ChevronUp, FolderKanban, Plus } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { celebrate } from "@/lib/celebrate";
import { projectPace } from "@/lib/projects";
import { createClient } from "@/lib/supabase/client";
import type { Project, ProjectProgress } from "@/lib/supabase/types";
import { ProjectCard } from "./project-card";
import { ProjectFormDialog, type ProjectPayload } from "./project-form-dialog";

type Editing = { mode: "create" } | { mode: "edit"; project: Project } | null;

export function ProjectsManager({
  today,
  initialProjects,
  initialProgress,
}: {
  today: string;
  initialProjects: Project[];
  initialProgress: ProjectProgress[];
}) {
  const [projects, setProjects] = useState(initialProjects);
  const [progress, setProgress] = useState(initialProgress);
  const [editing, setEditing] = useState<Editing>(null);
  const [showClosed, setShowClosed] = useState(false);
  const { requestCheck } = useAchievements();

  const doneOf = (id: string, list = progress) =>
    list.filter((r) => r.project_id === id).reduce((s, r) => s + Number(r.units_done), 0);

  const active = projects.filter((p) => p.status === "active");
  const closed = projects.filter((p) => p.status !== "active");

  async function patchProject(p: Project, patch: Partial<Project>) {
    const snapshot = projects;
    setProjects((list) => list.map((x) => (x.id === p.id ? { ...x, ...patch } : x)));
    const { error } = await createClient().from("projects").update(patch).eq("id", p.id);
    if (error) {
      setProjects(snapshot);
      toast.error("No se pudo actualizar el proyecto.");
      return false;
    }
    return true;
  }

  async function addProgress(p: Project, units: number, note: string | null) {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("project_progress")
      .insert({ project_id: p.id, date: today, units_done: units, note })
      .select()
      .single();
    if (error) {
      toast.error("No se pudo sumar el avance.");
      return false;
    }
    const next = [data, ...progress];
    setProgress(next);
    requestCheck();

    const pace = projectPace(p, doneOf(p.id, next), today);
    if (pace.health === "done" && p.total_units != null) {
      await patchProject(p, { status: "done", completed_at: new Date().toISOString() });
      void celebrate(null, "#FBBF24", true);
      toast.success(`¡${p.name} cumplido! 🎉`);
    }
    return true;
  }

  async function removeProgress(row: ProjectProgress) {
    const snapshot = progress;
    setProgress((list) => list.filter((r) => r.id !== row.id));
    const { error } = await createClient().from("project_progress").delete().eq("id", row.id);
    if (error) {
      setProgress(snapshot);
      toast.error("No se pudo borrar el avance.");
    }
  }

  async function save(payload: ProjectPayload) {
    const supabase = createClient();
    if (editing?.mode === "edit") {
      const ok = await patchProject(editing.project, payload);
      if (!ok) return false;
      toast.success("Proyecto actualizado.");
    } else {
      const { data, error } = await supabase.from("projects").insert(payload).select().single();
      if (error) {
        toast.error("No se pudo crear el proyecto.");
        return false;
      }
      setProjects((list) => [...list, data]);
      toast.success("Proyecto creado.");
    }
    setEditing(null);
    return true;
  }

  return (
    <div className="space-y-6">
      <Button className="h-12 w-full rounded-2xl text-base" onClick={() => setEditing({ mode: "create" })}>
        <Plus className="size-5" />
        Nuevo proyecto
      </Button>

      {active.length === 0 ? (
        <EmptyState icon={<FolderKanban className="size-6" />} title="No tenés proyectos activos">
          Creá uno con su total y su fecha límite, y la app te dice cuánto hacer por día.
        </EmptyState>
      ) : (
        <ul className="space-y-3">
          {active.map((p) => (
            <li key={p.id}>
              <ProjectCard
                project={p}
                pace={projectPace(p, doneOf(p.id), today)}
                history={progress.filter((r) => r.project_id === p.id)}
                onAdd={(units, note) => addProgress(p, units, note)}
                onRemoveProgress={removeProgress}
                onEdit={() => setEditing({ mode: "edit", project: p })}
                onComplete={async () => {
                  if (await patchProject(p, { status: "done", completed_at: new Date().toISOString() })) {
                    requestCheck();
                    void celebrate(null, "#FBBF24", true);
                    toast.success(`¡${p.name} cumplido! 🎉`);
                  }
                }}
                onArchive={async () => {
                  if (await patchProject(p, { status: "archived" })) {
                    toast(`"${p.name}" archivado.`, {
                      action: { label: "Deshacer", onClick: () => void patchProject(p, { status: "active" }) },
                    });
                  }
                }}
              />
            </li>
          ))}
        </ul>
      )}

      {closed.length > 0 && (
        <section>
          <button
            type="button"
            onClick={() => setShowClosed((s) => !s)}
            className="flex h-11 items-center gap-1 px-1 text-sm text-muted-foreground"
          >
            {showClosed ? <ChevronUp className="size-4" /> : <ChevronDown className="size-4" />}
            Cumplidos y archivados ({closed.length})
          </button>
          {showClosed && (
            <ul className="mt-2 space-y-2">
              {closed.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center gap-3 rounded-2xl bg-card/60 py-2 pr-2 pl-4 ring-1 ring-foreground/5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{p.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {p.status === "done" ? "Cumplido" : "Archivado"}
                    </span>
                  </span>
                  <Button
                    variant="ghost"
                    className="h-10"
                    onClick={() => void patchProject(p, { status: "active", completed_at: null })}
                  >
                    Reabrir
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <ProjectFormDialog
        key={editing?.mode === "edit" ? editing.project.id : editing?.mode ?? "closed"}
        open={editing !== null}
        project={editing?.mode === "edit" ? editing.project : null}
        today={today}
        onClose={() => setEditing(null)}
        onSave={save}
      />
    </div>
  );
}
