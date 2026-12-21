"use server";

import { getSession } from "@/lib/data";
import { isPushConfigured, sendPushToUser } from "@/lib/push";

type SerializedSubscription = { endpoint: string; keys: { p256dh: string; auth: string } };

export async function savePushSubscription(sub: SerializedSubscription) {
  const { supabase, userId } = await getSession();
  if (!sub?.endpoint?.startsWith("https://") || !sub.keys?.p256dh || !sub.keys?.auth) {
    throw new Error("Suscripción inválida.");
  }
  const { error } = await supabase
    .from("push_subscriptions")
    .upsert(
      { user_id: userId, endpoint: sub.endpoint, p256dh: sub.keys.p256dh, auth: sub.keys.auth },
      { onConflict: "endpoint" },
    );
  if (error) throw new Error("No se pudo guardar la suscripción.");
}

export async function deletePushSubscription(endpoint: string) {
  const { supabase } = await getSession();
  await supabase.from("push_subscriptions").delete().eq("endpoint", endpoint);
}

export async function sendTestPush(): Promise<{ ok: boolean; message: string }> {
  if (!isPushConfigured()) return { ok: false, message: "Faltan las claves VAPID en el servidor." };
  const { supabase, userId } = await getSession();
  const r = await sendPushToUser(supabase, userId, {
    title: "¡Funciona! 🔔",
    body: "Así te va a llegar el recordatorio de las 21:00.",
  });
  return r.sent > 0
    ? { ok: true, message: "Notificación enviada." }
    : { ok: false, message: "No se pudo enviar. Probá desactivar y volver a activar." };
}
