import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/achievements/badge";
import type { Gamification } from "@/lib/stats/gamification";

export function AchievementsSummary({
  achievements,
}: {
  achievements: Gamification["achievements"];
}) {
  const applicable = achievements.filter(
    (a) => a.progress !== null || a.earned,
  );
  const earned = applicable
    .filter((a) => a.earned)
    .sort((a, b) => (b.unlockedAt ?? "9").localeCompare(a.unlockedAt ?? "9"));
  // El más cerca de desbloquearse, para motivar.
  const next = applicable
    .filter((a) => !a.earned && a.progress)
    .sort(
      (a, b) =>
        b.progress!.current / b.progress!.target -
        a.progress!.current / a.progress!.target,
    )[0];

  return (
    <Link
      href="/dashboard/logros"
      className="block space-y-3 rounded-2xl bg-card p-4 ring-1 ring-foreground/10 transition-colors hover:bg-foreground/5"
    >
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Logros</h2>
        <span className="flex items-center gap-1 text-sm text-muted-foreground tabular-nums">
          {earned.length}/{applicable.length}
          <ChevronRight className="size-4" />
        </span>
      </div>
      {earned.length ? (
        <div className="flex gap-2 overflow-hidden">
          {earned.slice(0, 6).map((a) => (
            <Badge key={a.key} achievementKey={a.key} earned size={44} />
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Todavía no desbloqueaste ninguno. El primero está a un tilde.
        </p>
      )}
      {next && (
        <p className="text-xs text-muted-foreground">
          Próximo: <span className="text-foreground">{next.title}</span> ·{" "}
          {next.progress!.current}/{next.progress!.target}
          {next.progress!.unit ? ` ${next.progress!.unit}` : ""}
        </p>
      )}
    </Link>
  );
}
