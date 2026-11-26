// Planing Me · asistente. Recibe la conversación y un resumen de la agenda del usuario,
// y devuelve una respuesta + propuestas de cambios que la app enseña para aceptar o descartar.
// Secretos necesarios (Edge Functions → Secrets): ANTHROPIC_API_KEY
// Opcionales: ASSISTANT_MODEL (por defecto claude-opus-5-5), ASSISTANT_DAILY_LIMIT (por defecto 30)
import Anthropic from "npm:@anthropic-ai/sdk@1.8.0";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const MODEL = Deno.env.get("ASSISTANT_MODEL") || "claude-opus-5-5";
const DAILY_LIMIT = Number(Deno.env.get("ASSISTANT_DAILY_LIMIT") || 30);
const anthropic = new Anthropic(); // lee ANTHROPIC_API_KEY
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SYSTEM = `Eres el asistente de Planing Me, una agenda personal. Hablas en español de España, en tono cercano y breve (2-4 frases salvo que te pidan detalle).
Tu trabajo: ayudar a la persona a planificar días, semanas y meses, crear actividades, tareas y recordatorios, moverlas, y responder preguntas sobre su agenda.
Reglas:
- Usa SOLO la agenda que recibes en el contexto; no inventes actividades que no estén ahí.
- Cuando la persona pida crear, mover, cambiar o borrar algo, devuélvelo en "actions". La app le enseñará cada propuesta y ella decidirá; nunca digas que ya está guardado: di que te propones hacerlo y que puede aceptarlo.
- Para mover o editar algo existente usa su "key" exacta del contexto en el campo "key". Para crear, "key" es null.
- Evita solapes con lo que ya hay, respeta los descansos y la jornada indicados, y no propongas mover actividades con "fixed": true salvo que te lo pidan expresamente.
- Si una petición es ambigua (falta el día o la hora y no se puede deducir), pregunta en "reply" y no propongas acciones.
- Fechas en formato YYYY-MM-DD, horas en HH:MM de 24 h, hora local de la persona.
- type: "task" (tarea), "event" (cita o actividad con hora), "reminder" (recordatorio puntual con hora).
- priority: "none", "low", "medium", "high" o "urgent".
- repeat_freq: "none", "daily", "weekly" o "monthly"; repeat_days usa 1=lunes … 7=domingo (solo para weekly).
- category: usa el nombre exacto de una de sus categorías o null.`;

const nullable = (t: string) => ({ type: [t, "null"] });
const ACTION = {
  type: "object",
  additionalProperties: false,
  required: ["op", "key", "type", "title", "date", "start", "end", "category", "priority", "repeat_freq", "repeat_days", "due", "notes", "summary"],
  properties: {
    op: { type: "string", enum: ["create", "update", "delete"] },
    key: nullable("string"),
    type: { type: ["string", "null"], enum: ["task", "event", "reminder", null] },
    title: nullable("string"),
    date: nullable("string"),
    start: nullable("string"),
    end: nullable("string"),
    category: nullable("string"),
    priority: { type: ["string", "null"], enum: ["none", "low", "medium", "high", "urgent", null] },
    repeat_freq: { type: ["string", "null"], enum: ["none", "daily", "weekly", "monthly", null] },
    repeat_days: { type: ["array", "null"], items: { type: "integer" } },
    due: nullable("string"),
    notes: nullable("string"),
    summary: { type: "string", description: "Frase corta que describe el cambio, p. ej. «Gimnasio el lunes de 18:00 a 19:30»" },
  },
};
const OUTPUT = {
  type: "object",
  additionalProperties: false,
  required: ["reply", "actions"],
  properties: { reply: { type: "string" }, actions: { type: "array", items: ACTION } },
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    // 1. ¿Quién es? (sesión de Supabase del usuario)
    const token = (req.headers.get("Authorization") || "").replace("Bearer ", "");
    const { data: u, error: ue } = await admin.auth.getUser(token);
    if (ue || !u?.user) return json({ error: "Inicia sesión para usar el asistente." }, 401);
    const userId = u.user.id;

    // 2. Límite diario por persona
    const day = new Date().toISOString().slice(0, 10);
    const { data: usage } = await admin.from("assistant_usage").select("count").eq("user_id", userId).eq("day", day).maybeSingle();
    const used = usage?.count ?? 0;
    if (used >= DAILY_LIMIT) return json({ error: `Has llegado al límite de ${DAILY_LIMIT} mensajes de hoy. Mañana puedes seguir.` }, 429);

    const { messages, context } = await req.json();
    if (!Array.isArray(messages) || !messages.length) return json({ error: "Mensaje vacío" }, 400);
    const history = messages.slice(-20).map((m: { role: string; content: string }) => ({ role: m.role === "assistant" ? "assistant" : "user", content: String(m.content).slice(0, 4000) })) as Anthropic.Beta.BetaMessageParam[];
    // el contexto de la agenda va en el último mensaje del usuario (cambia en cada petición)
    const last = history[history.length - 1];
    last.content = `<agenda>\n${JSON.stringify(context).slice(0, 60000)}\n</agenda>\n\n${last.content}`;

    const isHaiku = MODEL.includes("haiku");
    const response = await anthropic.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: history,
      output_config: { effort: "low", format: { type: "json_schema", schema: OUTPUT } },
      ...(isHaiku ? {} : { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" }),
    });

    await admin.from("assistant_usage").upsert({ user_id: userId, day, count: used + 1 });

    if (response.stop_reason === "refusal") return json({ reply: "Lo siento, con eso no puedo ayudarte. ¿Probamos con otra cosa?", actions: [] });
    if (response.stop_reason === "max_tokens") return json({ reply: "Me he liado con una respuesta demasiado larga. ¿Puedes pedírmelo por partes?", actions: [] });
    const text = response.content.filter((b) => b.type === "text").map((b) => (b as { text: string }).text).join("");
    let out: { reply: string; actions: unknown[] };
    try { out = JSON.parse(text); } catch { out = { reply: text || "No te he entendido bien, ¿me lo repites?", actions: [] }; }
    return json({ ...out, remaining: DAILY_LIMIT - used - 1 });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json({ error: "El asistente está muy ocupado ahora mismo. Prueba en un minuto." }, 429);
    if (e instanceof Anthropic.AuthenticationError) return json({ error: "La clave de la API de Anthropic no es válida. Revisa el secreto ANTHROPIC_API_KEY." }, 500);
    if (e instanceof Anthropic.APIError) { console.error("anthropic", e.status, e.message); return json({ error: "El asistente no está disponible ahora mismo." }, 502); }
    console.error(e);
    return json({ error: "Ha fallado algo en el servidor." }, 500);
  }
});
