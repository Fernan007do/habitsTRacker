import type { Metadata } from "next";
import { Suspense } from "react";
import { ListSkeleton, PageHeader } from "@/components/page-header";
import { getLoadedAt, getSession, getToday } from "@/lib/data";
import { ProjectsManager } from "./projects-manager";

export const metadata: Metadata = { title: "Proyectos" };

async function ProjectsLoader() {
  const { supabase, profile } = await getSession();
  const today = await getToday(profile.timezone);
  const loadedAt = await getLoadedAt();
  const [projects, progress] = await Promise.all([
    supabase.from("projects").select("*").order("deadline", { ascending: true, nullsFirst: false }),
    supabase.from("project_progress").select("*").order("date", { ascending: false }).order("created_at", { ascending: false }),
  ]);
  if (projects.error || progress.error) throw new Error("No se pudieron cargar tus proyectos.");
  return (
    <ProjectsManager
      today={today}
      loadedAt={loadedAt}
      initialProjects={projects.data}
      initialProgress={progress.data}
    />
  );
}

export default function ProyectosPage() {
  return (
    <>
      <PageHeader title="Proyectos" subtitle="Tus deberes con fecha límite" />
      <Suspense fallback={<ListSkeleton rows={3} />}>
        <ProjectsLoader />
      </Suspense>
    </>
  );
}
