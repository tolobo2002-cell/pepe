// Planing Me · envía las notificaciones push que ya han llegado a su hora.
// Se ejecuta cada minuto (ver cron.sql). Variables necesarias (Edge Functions → Secrets):
//   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (p. ej. https://tu-app.github.io), CRON_SECRET
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") || "mailto:avisos@planing.me", Deno.env.get("VAPID_PUBLIC_KEY")!, Deno.env.get("VAPID_PRIVATE_KEY")!);

Deno.serve(async (req) => {
  if (req.headers.get("x-cron-secret") !== Deno.env.get("CRON_SECRET")) return new Response("forbidden", { status: 403 });
  const now = new Date();
  const since = new Date(now.getTime() - 3 * 3600_000); // no enviar avisos de hace más de 3 h
  const { data: due, error } = await sb.from("notification_queue").select("*").is("sent_at", null).lte("fire_at", now.toISOString()).gte("fire_at", since.toISOString()).order("fire_at").limit(300);
  if (error) return new Response(error.message, { status: 500 });
  if (!due?.length) return Response.json({ sent: 0 });

  // marcar primero como enviados para no duplicar si la función se solapa
  const ids = due.map((n) => n.id);
  await sb.from("notification_queue").update({ sent_at: now.toISOString() }).in("id", ids);

  const users = [...new Set(due.map((n) => n.user_id))];
  const { data: subs } = await sb.from("push_subscriptions").select("*").in("user_id", users);
  let sent = 0;
  for (const n of due) {
    const payload = JSON.stringify({ title: n.title, body: n.body, url: n.url, tag: n.tag });
    for (const s of (subs || []).filter((x) => x.user_id === n.user_id)) {
      try { await webpush.sendNotification(s.subscription, payload, { TTL: 3600, urgency: "high" }); sent++; }
      catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) await sb.from("push_subscriptions").delete().eq("id", s.id); // el dispositivo ya no existe
        else console.error("push", code, (e as Error).message);
      }
    }
  }
  return Response.json({ sent, notifications: due.length });
});
