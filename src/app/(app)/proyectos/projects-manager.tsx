"use client";

import { useOffline } from "@/components/offline/offline-provider";
import { useOfflineView } from "@/components/offline/use-offline-view";
import { useMemo, useState } from "react";
import { ChevronDown, ChevronUp, FolderKanban, Plus } from "lucide-react";
import { toast } from "sonner";
import { EmptyState } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { celebrate } from "@/lib/celebrate";
import { projectPace } from "@/lib/projects";
import { uuid, type Op } from "@/lib/offline/ops";
import { overlayProgress, overlayProjects } from "@/lib/offline/overlay";
import { createClient } from "@/lib/supabase/client";
import type { Project, ProjectProgress } from "@/lib/supabase/types";
import { ProjectCard } from "./project-card";
import { ProjectFormDialog, type ProjectPayload } from "./project-form-dialog";

type Editing = { mode: "create" } | { mode: "edit"; project: Project } | null;
type Data = { projects: Project[]; progress: ProjectProgress[] };

function applyOps(data: Data, ops: Op[]): Data {
  return {
    projects: overlayProjects(data.projects, ops),
    progress: overlayProgress(data.progress, ops).map((r) => ({ user_id: "", created_at: "", ...r })),
  };
}

/** Avances y cambios de estado funcionan sin conexión; crear o editar un proyecto, no. */
export function ProjectsManager({
  today,
  loadedAt,
  initialProjects,
  initialProgress,
}: {
  today: string;
  loadedAt: number;
  initialProjects: Project[];
  initialProgress: ProjectProgress[];
}) {
  const base = useMemo(() => ({ projects: initialProjects, progress: initialProgress }), [initialProjects, initialProgress]);
  const view = useOfflineView(base, loadedAt, applyOps);
  return (
    <ProjectsBoard
      key={view.key}
      today={today}
      initialProjects={view.value.projects}
      initialProgress={view.value.progress}
    />
  );
}

function ProjectsBoard({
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
  const { enqueue } = useOffline();

  const doneOf = (id: string, list = progress) =>
    list.filter((r) => r.project_id === id).reduce((s, r) => s + Number(r.units_done), 0);

  const active = projects.filter((p) => p.status === "active");
  const closed = projects.filter((p) => p.status !== "active");

  /** Cumplido / archivado / reabierto: va a la cola, anda sin conexión. */
  function setStatus(p: Project, patch: Pick<Project, "status"> & { completed_at?: string | null }) {
    setProjects((list) => list.map((x) => (x.id === p.id ? { ...x, ...patch } : x)));
    enqueue({ kind: "project.update", projectId: p.id, patch }, p.name);
  }

  /** Editar los datos del proyecto necesita conexión. */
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
    // Id generado acá: si se reintenta el envío, no se duplica.
    const row: ProjectProgress = {
      id: uuid(),
      user_id: "",
      project_id: p.id,
      date: today,
      units_done: units,
      note,
      created_at: new Date().toISOString(),
    };
    const next = [row, ...progress];
    setProgress(next);
    enqueue({ kind: "project_progress.add", rowId: row.id, projectId: p.id, date: today, units, note }, p.name);

    const pace = projectPace(p, doneOf(p.id, next), today);
    if (pace.health === "done" && p.total_units != null) {
      setStatus(p, { status: "done", completed_at: new Date().toISOString() });
      void celebrate(null, "#FBBF24", true);
      toast.success(`¡${p.name} cumplido! 🎉`);
    }
    return true;
  }

  function removeProgress(row: ProjectProgress) {
    setProgress((list) => list.filter((r) => r.id !== row.id));
    const name = projects.find((p) => p.id === row.project_id)?.name ?? "Proyecto";
    enqueue({ kind: "project_progress.delete", rowId: row.id }, name);
  }

  async function save(payload: ProjectPayload) {
    const supabase = createClient();
    if (!navigator.onLine) {
      toast.error("Para crear o editar un proyecto necesitás conexión. Los avances sí se guardan sin señal.");
      return false;
    }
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
                onComplete={() => {
                  setStatus(p, { status: "done", completed_at: new Date().toISOString() });
                  void celebrate(null, "#FBBF24", true);
                  toast.success(`¡${p.name} cumplido! 🎉`);
                }}
                onArchive={() => {
                  setStatus(p, { status: "archived" });
                  toast(`"${p.name}" archivado.`, {
                    action: { label: "Deshacer", onClick: () => setStatus(p, { status: "active" }) },
                  });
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
                    onClick={() => setStatus(p, { status: "active", completed_at: null })}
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
