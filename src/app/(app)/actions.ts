"use server";

import { syncAchievements } from "@/lib/stats/gamification";
import { loadStatsContext } from "@/lib/stats/load";

export type ProgressCheck = {
  level: { level: number; name: string };
  newly: { key: string; title: string; description: string }[];
};

/**
 * Se llama después de registrar algo: guarda los logros nuevos y devuelve
 * qué festejar. loadStatsContext valida la sesión (sin sesión, redirige a /login).
 */
export async function checkProgress(): Promise<ProgressCheck> {
  const ctx = await loadStatsContext();
  const { level, newly } = await syncAchievements(ctx);
  return {
    level: { level: level.level, name: level.name },
    newly: newly.map(({ key, title, description }) => ({ key, title, description })),
  };
}
