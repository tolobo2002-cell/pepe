// Entiende frases rápidas como «gimnasio mañana a las 18:30 #deporte !» o «recuérdame pagar el alquiler el viernes a las 10»
import { today, addDays, weekday, fromMin, toMin, pad } from './dates.js';

const norm = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
const KEYWORDS = [
  [/\b(gym|gimnasio|entreno|entrenar|correr|futbol|padel|piscina|crossfit|pierna|pecho|espalda)\b/, 'gimnasio'],
  [/\b(clase|examen|estudiar|repasar|unir|tema|apuntes|trabajo final|tfg|entrega|actividad|asignatura)\b/, 'estudios'],
  [/\b(pagar|factura|banco|transferencia|seguro|hacienda|cuota|recibo|gestoria|impuesto)\b/, 'finanzas'],
  [/\b(fiesta|evento|boda|cumple|cumpleanos|concierto|homecoming|quedada)\b/, 'eventos'],
  [/\b(reunion|cliente|proveedor|presupuesto|peña|pena|bar|bares|post|instagram|marketing)\b/, 'trabajo'],
  [/\b(medico|dentista|familia|cena|comida con|amigos|cita)\b/, 'vida personal'],
];

export function parseQuick(text, categories) {
  let s = ' ' + text + ' ';
  const n = () => norm(s);
  const out = {};
  const cut = (re) => { const m = n().match(re); if (!m) return null; s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length); return m; };

  if (cut(/\s(recuerdame|recordar|recordatorio:?)\s/)) out.type = 'reminder';
  if (cut(/\s(urgente|!!)\s/) || cut(/\s!\s/)) out.priority = 'urgent';
  else if (cut(/\s(importante)\s/)) out.priority = 'high';

  // repeticiones
  let m;
  if ((m = cut(/\s(cada dia|todos los dias|diariamente|diario)\s/))) out.repeat = { freq: 'daily', interval: 1, days: [], until: null };
  else if ((m = cut(/\s(?:cada|todos los)\s(lunes|martes|miercoles|jueves|viernes|sabados?|domingos?)\s/))) { const d = DIAS.findIndex((x) => m[1].startsWith(x.slice(0, 5))) + 1; out.repeat = { freq: 'weekly', interval: 1, days: [d], until: null }; out._wd = d; }
  else if (cut(/\s(cada semana|semanalmente|semanal)\s/)) out.repeat = { freq: 'weekly', interval: 1, days: [], until: null };
  else if (cut(/\s(cada mes|mensualmente|mensual)\s/)) out.repeat = { freq: 'monthly', interval: 1, days: [], until: null };

  // fecha
  const t = today();
  if (cut(/\spasado manana\s/)) out.date = addDays(t, 2);
  else if (cut(/(?<!de la)\smanana\s/)) out.date = addDays(t, 1);
  else if (cut(/\shoy\s/)) out.date = t;
  else if ((m = cut(/\s(?:el\s)?(?:proximo\s)?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\s/))) {
    const wd = DIAS.indexOf(m[1]) + 1; let diff = (wd - weekday(t) + 7) % 7; if (diff === 0) diff = 7; out.date = addDays(t, diff);
  } else if ((m = cut(/\s(?:el\s)?(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{2,4}))?\s/))) {
    let y = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : Number(t.slice(0, 4));
    const cand = `${y}-${pad(m[2])}-${pad(m[1])}`; out.date = !m[3] && cand < t ? `${y + 1}-${pad(m[2])}-${pad(m[1])}` : cand;
  }
  if (out._wd && !out.date) { let diff = (out._wd - weekday(t) + 7) % 7; out.date = addDays(t, diff); }
  delete out._wd;

  // duración («durante 2 h», «1,5 horas», «45 min»)
  if ((m = cut(/\s(?:durante\s)(\d+(?:[.,]\d)?)\s?(?:horas?|h)\s/)) || (m = cut(/\s(\d+(?:[.,]\d)?)\s?horas?\s/))) out.duration = Math.round(parseFloat(m[1].replace(',', '.')) * 60);
  else if ((m = cut(/\s(?:durante\s)?(\d+)\s?(?:minutos|min)\s/))) out.duration = Number(m[1]);

  // hora
  if ((m = cut(/\s(?:de|desde)\s(\d{1,2})(?:[:.](\d{2}))?\s?(?:h\s)?(?:a|hasta)\s(\d{1,2})(?:[:.](\d{2}))?\s?h?\s/))) {
    out.start = `${pad(m[1])}:${m[2] || '00'}`; out.end = `${pad(m[3])}:${m[4] || '00'}`;
  } else if ((m = cut(/\s(?:a las?|sobre las?)\s(\d{1,2})(?:[:.](\d{2}))?(\sy media|\sy cuarto|\smenos cuarto)?(?:\s?h)?(\sde la (?:manana|tarde|noche))?\s/)) || (m = cut(/\s(\d{1,2})[:.](\d{2})()()\s/)) || (m = cut(/\s(\d{1,2})h()()()\s/))) {
    let h = Number(m[1]); let mi = Number(m[2] || 0);
    if (m[3]) { if (m[3].includes('media')) mi = 30; else if (m[3].includes('y cuarto')) mi = 15; else { mi = 45; h -= 1; } }
    if (m[4] && /tarde|noche/.test(m[4]) && h < 12) h += 12;
    if (!m[4] && h >= 1 && h <= 7 && !m[2] && !m[3]) h += 12; // «a las 6» → 18:00
    if (h < 24 && mi < 60) out.start = `${pad(h)}:${pad(mi)}`;
  }
  if (out.start && !out.end) out.end = fromMin(toMin(out.start) + (out.duration || 60));
  if (out.start && !out.date) out.date = t;

  // categoría con #
  if ((m = cut(/\s#([\p{L}\d_-]+)\s/u))) {
    const k = norm(m[1]); const c = categories.find((c) => norm(c.name).startsWith(k) || norm(c.name).includes(k));
    if (c) out.categoryId = c.id;
  }
  if (!out.categoryId) {
    const nt = norm(text);
    for (const [re, name] of KEYWORDS) if (re.test(nt)) { const c = categories.find((c) => norm(c.name).startsWith(name)); if (c) { out.categoryId = c.id; out.autoCat = true; break; } }
  }
  out.title = s.replace(/\s+/g, ' ').replace(/^\s*(el|la|a las)\s/i, ' ').trim();
  out.title = out.title.replace(/\s(el|a las|a la|de|para)$/i, '').trim();
  if (out.title) out.title = out.title[0].toUpperCase() + out.title.slice(1);
  return out;
}
