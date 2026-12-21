import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./supabase/types";

export const isPushConfigured = () =>
  Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY,
  );

let configured = false;
function setup() {
  if (configured) return;
  // El "subject" identifica a la app ante Google/Apple: se usa la URL del sitio.
  const site = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  setVapidDetails(
    process.env.VAPID_SUBJECT ??
      (site ? `https://${site}` : "https://habitos.app"),
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
    process.env.VAPID_PRIVATE_KEY!,
  );
  configured = true;
}

/** Manda una notificación a todos los dispositivos del usuario. Borra los que ya no existen. */
export async function sendPushToUser(
  supabase: SupabaseClient<Database>,
  userId: string,
  payload: { title: string; body: string; url?: string },
): Promise<{ sent: number; failed: number }> {
  setup();
  const { data: subs, error } = await supabase
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .eq("user_id", userId);
  if (error) throw new Error(error.message);

  let sent = 0;
  let failed = 0;
  for (const s of subs ?? []) {
    try {
      await sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        JSON.stringify({ url: "/hoy", ...payload }),
        { TTL: 60 * 60 * 3 },
      );
      sent++;
    } catch (e) {
      failed++;
      const status = (e as { statusCode?: number }).statusCode;
      // 404/410: el dispositivo se dio de baja; no tiene sentido seguir intentando.
      if (status === 404 || status === 410)
        await supabase.from("push_subscriptions").delete().eq("id", s.id);
    }
  }
  return { sent, failed };
}
