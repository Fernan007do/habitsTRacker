import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ChevronLeft } from "lucide-react";
import { Badge } from "@/components/achievements/badge";
import { ListSkeleton, PageHeader } from "@/components/page-header";
import { ProgressBar } from "@/components/progress-ring";
import { getSession } from "@/lib/data";
import { shortDayLabel, todayInTz } from "@/lib/dates";
import { evaluateGamification } from "@/lib/stats/gamification";
import { loadStatsContext } from "@/lib/stats/load";

export const metadata: Metadata = { title: "Logros" };

async function AchievementsLoader() {
  const ctx = await loadStatsContext();
  const { profile } = await getSession();
  const { achievements, level } = await evaluateGamification(ctx);
  const list = achievements.filter((a) => a.progress !== null || a.earned);
  const earned = list.filter((a) => a.earned);
  const locked = list
    .filter((a) => !a.earned)
    .sort(
      (a, b) =>
        b.progress!.current / b.progress!.target -
        a.progress!.current / a.progress!.target,
    );

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-4 rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
        <div className="flex-1 space-y-1.5">
          <p className="text-sm text-muted-foreground">
            Nivel {level.level} ·{" "}
            <span className="font-medium text-foreground">{level.name}</span>
          </p>
          <ProgressBar value={level.progress} color="#FBBF24" />
        </div>
        <p className="text-2xl font-semibold tabular-nums">
          {earned.length}
          <span className="text-base text-muted-foreground">
            /{list.length}
          </span>
        </p>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2">
        {[...earned, ...locked].map((a) => (
          <li
            key={a.key}
            className={`flex items-center gap-4 rounded-2xl p-4 ring-1 ${
              a.earned
                ? "bg-card ring-amber-400/30"
                : "bg-card/50 ring-foreground/10"
            }`}
          >
            <Badge achievementKey={a.key} earned={a.earned} />
            <div className="min-w-0 flex-1 space-y-1">
              <p
                className={`font-semibold ${a.earned ? "" : "text-muted-foreground"}`}
              >
                {a.title}
              </p>
              <p className="text-sm leading-snug text-muted-foreground">
                {a.description}
              </p>
              {a.earned ? (
                <p className="text-xs text-amber-500 dark:text-amber-300">
                  {a.unlockedAt
                    ? `Desbloqueado el ${shortDayLabel(todayInTz(profile.timezone, new Date(a.unlockedAt)))}`
                    : "¡Recién ganado!"}
                </p>
              ) : (
                a.progress &&
                a.progress.target > 1 && (
                  <div className="space-y-1 pt-1">
                    <ProgressBar
                      value={a.progress.current / a.progress.target}
                      color="#FBBF24"
                    />
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {a.progress.current}/{a.progress.target}
                      {a.progress.unit ? ` ${a.progress.unit}` : ""}
                    </p>
                  </div>
                )
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function LogrosPage() {
  return (
    <>
      <Link
        href="/dashboard"
        className="mb-2 -ml-1 inline-flex h-10 items-center gap-1 text-sm text-muted-foreground"
      >
        <ChevronLeft className="size-4" />
        Dashboard
      </Link>
      <PageHeader title="Logros" />
      <Suspense fallback={<ListSkeleton rows={6} />}>
        <AchievementsLoader />
      </Suspense>
    </>
  );
}
