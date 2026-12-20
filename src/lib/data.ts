import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "./supabase/server";
import { DEFAULT_TIMEZONE } from "./dates";
import type { Profile } from "./supabase/types";

/**
 * Usuario y perfil actuales. `cache` evita repetir la consulta
 * dentro del mismo request (layout + página).
 */
export const getSession = cache(async () => {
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
    created_at: new Date().toISOString(),
  };

  return { supabase, userId, profile: safeProfile };
});
