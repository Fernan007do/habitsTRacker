import Link from "next/link";
import { ChevronRight, FolderKanban } from "lucide-react";
import { HealthBadge } from "@/components/project-health";
import { paceSentence, type ProjectPace } from "@/lib/projects";

export type BannerProject = { id: string; name: string; unit: string | null; pace: ProjectPace };

/** Proyectos que vencen en ≤ 7 días o vienen atrasados. */
export function ProjectsBanner({ projects }: { projects: BannerProject[] }) {
  if (projects.length === 0) return null;
  return (
    <Link
      href="/proyectos"
      className="mb-6 block rounded-2xl bg-card p-4 ring-1 ring-amber-400/25 transition-colors hover:bg-foreground/5"
    >
      <p className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
        <FolderKanban className="size-3.5 text-amber-400" />
        Proyectos que piden atención
        <ChevronRight className="ml-auto size-4" />
      </p>
      <ul className="space-y-2.5">
        {projects.map((p) => (
          <li key={p.id} className="space-y-0.5">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-medium">{p.name}</span>
              <HealthBadge health={p.pace.health} className="shrink-0" />
            </div>
            <p className="text-xs text-muted-foreground tabular-nums">{paceSentence(p.pace, p.unit)}</p>
          </li>
        ))}
      </ul>
    </Link>
  );
}
