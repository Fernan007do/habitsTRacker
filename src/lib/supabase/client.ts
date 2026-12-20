import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./types";
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL, assertSupabaseEnv } from "./env";

let client: ReturnType<typeof createBrowserClient<Database>> | undefined;

/** Cliente de Supabase para componentes del navegador (uno solo por pestaña). */
export function createClient() {
  if (!client) {
    assertSupabaseEnv();
    client = createBrowserClient<Database>(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  }
  return client;
}
