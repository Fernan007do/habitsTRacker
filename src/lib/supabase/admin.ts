import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { SUPABASE_URL, assertSupabaseEnv } from "./env";
import type { Database } from "./types";

/**
 * Cliente con la clave secreta: se saltea RLS. SOLO para tareas del servidor
 * sin sesión (los cron jobs), filtrando siempre por user_id a mano.
 * Nunca lo importes desde un componente de cliente.
 */
export function createAdminClient() {
  assertSupabaseEnv();
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) throw new Error("Falta SUPABASE_SECRET_KEY en las variables del servidor.");
  return createSupabaseClient<Database>(SUPABASE_URL, secret, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
