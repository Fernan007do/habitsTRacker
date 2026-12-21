import "server-only";
import { getSession } from "../data";
import { todayInTz } from "../dates";
import { evaluateAchievements, type AchievementStatus } from "./achievements";
import type { StatsContext } from "./load";
import { habitStreak } from "./streaks";
import { computeXp, levelFor, perfectWeeks, type LevelInfo } from "./xp";

export type Gamification = {
  level: LevelInfo;
  achievements: (AchievementStatus & { unlockedAt: string | null })[];
};

/**
 * Evalúa XP, nivel y logros a partir del historial. No escribe nada:
 * guardar los logros nuevos es tarea de `syncAchievements`.
 */
export async function evaluateGamification(
  ctx: StatsContext,
): Promise<Gamification> {
  const { supabase } = await getSession();
  const [projectsRes, slipsRes, checkinsRes, unlockedRes] = await Promise.all([
    supabase.from("projects").select("status, deadline, completed_at"),
    supabase.from("slip_notes").select("id", { count: "exact", head: true }),
    supabase.from("daily_checkins").select("date").lte("date", ctx.today),
    supabase
      .from("achievements_unlocked")
      .select("achievement_key, unlocked_at"),
  ]);
  const error =
    projectsRes.error ??
    slipsRes.error ??
    checkinsRes.error ??
    unlockedRes.error;
  if (error)
    throw new Error(`No se pudieron cargar tus logros: ${error.message}`);

  const streaks = new Map(
    ctx.habits.map((h) => [
      h.id,
      habitStreak(h, ctx.index, ctx.pauses, ctx.today),
    ]),
  );
  const xp = computeXp(ctx.habits, ctx.index, ctx.pauses, streaks, ctx.today);

  const statuses = evaluateAchievements({
    today: ctx.today,
    habits: ctx.habits,
    index: ctx.index,
    pauses: ctx.pauses,
    streaks,
    xp,
    perfectWeeks: perfectWeeks(ctx.habits, ctx.index, ctx.pauses, ctx.today),
    projects: (projectsRes.data ?? []).map((p) => ({
      status: p.status,
      deadline: p.deadline,
      completedOn: p.completed_at
        ? todayInTz(ctx.timezone, new Date(p.completed_at))
        : null,
    })),
    checkinDates: (checkinsRes.data ?? []).map((c) => c.date),
    slipNotes: slipsRes.count ?? 0,
  });

  const unlocked = new Map(
    (unlockedRes.data ?? []).map((u) => [u.achievement_key, u.unlocked_at]),
  );
  return {
    level: levelFor(xp),
    // Lo ya desbloqueado queda ganado aunque después cambien los datos.
    achievements: statuses.map((s) => ({
      ...s,
      earned: s.earned || unlocked.has(s.key),
      unlockedAt: unlocked.get(s.key) ?? null,
    })),
  };
}

/** Guarda los logros recién ganados y devuelve solo los que se desbloquearon ahora. */
export async function syncAchievements(ctx: StatsContext) {
  const g = await evaluateGamification(ctx);
  const pending = g.achievements.filter((a) => a.earned && !a.unlockedAt);
  if (!pending.length)
    return { level: g.level, newly: [] as AchievementStatus[] };

  const { supabase } = await getSession();
  const { data, error } = await supabase
    .from("achievements_unlocked")
    .upsert(
      pending.map((a) => ({ achievement_key: a.key })),
      { onConflict: "user_id,achievement_key", ignoreDuplicates: true },
    )
    .select("achievement_key");
  if (error)
    throw new Error(`No se pudieron guardar tus logros: ${error.message}`);
  // Si dos chequeos corren a la vez, solo uno "gana" cada logro: no se festeja dos veces.
  const inserted = new Set((data ?? []).map((r) => r.achievement_key));
  return { level: g.level, newly: pending.filter((a) => inserted.has(a.key)) };
}
