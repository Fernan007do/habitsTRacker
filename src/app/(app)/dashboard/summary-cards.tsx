import { Flame, ShieldCheck, Sparkles } from "lucide-react";
import { ProgressBar, ProgressRing } from "@/components/progress-ring";
import type { DashboardData } from "@/lib/stats/dashboard";

const nf = new Intl.NumberFormat("es-AR");

function Tile({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-32 flex-col justify-between gap-2 rounded-2xl bg-card p-4 ring-1 ring-foreground/10">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}

export function SummaryCards({ data }: { data: DashboardData }) {
  const { level, todayScore, bestActive, longestClean } = data;
  const todayRatio = todayScore.total ? todayScore.done / todayScore.total : 0;

  return (
    <div className="grid grid-cols-2 gap-3">
      <Tile label={`Nivel ${level.level}`}>
        <div>
          <p className="flex items-center gap-1.5 text-lg leading-tight font-semibold">
            <Sparkles className="size-4 shrink-0 text-amber-300" />
            {level.name}
          </p>
          <p className="text-xs text-muted-foreground tabular-nums">{nf.format(level.xp)} XP</p>
        </div>
        <div className="space-y-1">
          <ProgressBar value={level.progress} color="#FBBF24" />
          <p className="text-[11px] text-muted-foreground tabular-nums">
            {level.nextMin === null
              ? "Nivel máximo"
              : `Faltan ${nf.format(level.nextMin - level.xp)} XP`}
          </p>
        </div>
      </Tile>

      <Tile label="Hoy">
        <div className="flex items-center gap-3">
          <ProgressRing value={todayRatio} size={56} stroke={6} color="var(--series-good)">
            <span className="text-xs font-semibold tabular-nums">{Math.round(todayRatio * 100)}%</span>
          </ProgressRing>
          <p className="text-2xl font-semibold tabular-nums">
            {todayScore.done}
            <span className="text-base text-muted-foreground">/{todayScore.total}</span>
          </p>
        </div>
      </Tile>

      <Tile label="Mejor racha activa">
        {bestActive ? (
          <div>
            <p className="flex items-center gap-1.5 text-2xl font-semibold tabular-nums">
              <Flame className="size-5 text-orange-400" />
              {bestActive.streak.current}
              <span className="text-sm font-normal text-muted-foreground">{bestActive.streak.unit}</span>
            </p>
            <p className="truncate text-xs text-muted-foreground">{bestActive.name}</p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Tildá un hábito hoy para arrancar una.</p>
        )}
      </Tile>

      <Tile label="Días limpio">
        {longestClean ? (
          <div>
            <p className="flex items-center gap-1.5 text-2xl font-semibold tabular-nums">
              <ShieldCheck className="size-5 text-emerald-400" />
              {longestClean.streak.current}
              <span className="text-sm font-normal text-muted-foreground">días</span>
            </p>
            <p className="truncate text-xs text-muted-foreground">{longestClean.name}</p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Sin hábitos a evitar.</p>
        )}
      </Tile>
    </div>
  );
}
