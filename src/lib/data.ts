import "server-only";
import { cache } from "react";
import { io } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { DEFAULT_TIMEZONE, todayInTz } from "./dates";
import type { Profile } from "./supabase/types";

/**
 * Usuario y perfil actuales. `cache` evita repetir la consulta
 * dentro del mismo request (layout + página).
 */
export const getSession = cache(async () => {
  // Supabase lee la hora actual para validar la sesión (vencimiento del token).
  // Con Cache Components eso tiene que ir después de io(): todo lo que sigue
  // se calcula en cada request, nunca en el prerender.
  await io();
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();

  const safeProfile: Profile = profile ?? {
    id: userId,
    display_name: null,
    theme: "dark",
    timezone: DEFAULT_TIMEZONE,
    created_at: "",
  };

  return { supabase, userId, profile: safeProfile };
});

/**
 * "Hoy" en tu zona horaria, calculado en cada request.
 * `io()` le avisa a Next que leemos la hora actual (con Cache Components
 * no se puede leer `new Date()` sin esto).
 */
/** Momento en que se generaron los datos (ms), para mostrar encima lo cargado sin conexión. */
export async function getLoadedAt(): Promise<number> {
  await io();
  return Date.now();
}

export async function getToday(timezone: string): Promise<string> {
  await io();
  return todayInTz(timezone);
}
