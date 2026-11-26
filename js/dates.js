// Utilidades de fechas y repeticiones (todo en hora local del dispositivo)

export const pad = (n) => String(n).padStart(2, '0');
export const toISODate = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseDate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const today = () => toISODate(new Date());
export const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return toISODate(d); };
export const addMonths = (s, n) => { const d = parseDate(s); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + n); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return toISODate(d); };
export const diffDays = (a, b) => Math.round((parseDate(b) - parseDate(a)) / 86400000);
export const weekday = (s) => { const w = parseDate(s).getDay(); return w === 0 ? 7 : w; }; // 1 = lunes … 7 = domingo
export const startOfWeek = (s) => addDays(s, 1 - weekday(s));
export const startOfMonth = (s) => s.slice(0, 8) + '01';
export const daysInMonth = (s) => { const d = parseDate(s); return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); };

export const toMin = (t) => { if (!t) return null; const [h, m] = t.split(':').map(Number); return h * 60 + m; };
export const fromMin = (m) => { m = Math.max(0, Math.min(24 * 60 - 1, Math.round(m))); return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`; };
export const nowMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
export const dateTime = (date, time) => { const d = parseDate(date); const m = toMin(time || '00:00'); d.setHours(Math.floor(m / 60), m % 60, 0, 0); return d; };

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const DIAS_C = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const DAY_NAMES = DIAS; export const DAY_SHORT = DIAS_C; export const MONTHS = MESES;

export const fmtLong = (s) => { const d = parseDate(s); return `${DIAS[d.getDay()]}, ${d.getDate()} de ${MESES[d.getMonth()]}`; };
export const fmtShort = (s) => { const d = parseDate(s); return `${DIAS_C[d.getDay()]} ${d.getDate()} ${MESES[d.getMonth()].slice(0, 3)}`; };
export const fmtMonth = (s) => { const d = parseDate(s); return `${MESES[d.getMonth()]} ${d.getFullYear()}`; };
export const relDay = (s) => {
  const n = diffDays(today(), s);
  if (n === 0) return 'Hoy'; if (n === 1) return 'Mañana'; if (n === -1) return 'Ayer';
  if (n === 2) return 'Pasado mañana';
  if (n > 2 && n < 7) return DIAS[parseDate(s).getDay()].replace(/^./, (c) => c.toUpperCase());
  return fmtShort(s);
};
export const fmtDur = (min) => { if (min < 60) return `${min} min`; const h = Math.floor(min / 60), m = min % 60; return m ? `${h} h ${m}` : `${h} h`; };

// ---------- Repeticiones ----------
// item.repeat = { freq: 'none'|'daily'|'weekly'|'monthly', interval: 1, days: [1..7], until: 'YYYY-MM-DD'|null }
// item.exceptions = { 'YYYY-MM-DD(original)': { deleted?, date?, start?, end?, status? } }

export function isRecurring(item) { return item.repeat && item.repeat.freq && item.repeat.freq !== 'none'; }

function matchesRule(item, d) {
  const r = item.repeat; const base = item.date;
  if (d < base) return false;
  if (r.until && d > r.until) return false;
  const iv = Math.max(1, r.interval || 1);
  if (r.freq === 'daily') return diffDays(base, d) % iv === 0;
  if (r.freq === 'weekly') {
    const days = r.days && r.days.length ? r.days : [weekday(base)];
    if (!days.includes(weekday(d))) return false;
    const w = Math.floor(diffDays(startOfWeek(base), startOfWeek(d)) / 7);
    return w % iv === 0;
  }
  if (r.freq === 'monthly') {
    const b = parseDate(base), x = parseDate(d);
    const months = (x.getFullYear() - b.getFullYear()) * 12 + (x.getMonth() - b.getMonth());
    if (months % iv) return false;
    const want = Math.min(b.getDate(), daysInMonth(d));
    return x.getDate() === want;
  }
  return false;
}

function occFrom(item, orig) {
  const ex = (item.exceptions || {})[orig] || {};
  const rec = isRecurring(item);
  const date = ex.date || orig;
  const span = item.endDate && item.date ? diffDays(item.date, item.endDate) : 0;
  return {
    id: item.id, key: rec ? `${item.id}@${orig}` : item.id, item, orig, recurring: rec,
    date, endDate: ex.date ? addDays(ex.date, span) : addDays(orig, span),
    start: ex.start !== undefined ? ex.start : item.start,
    end: ex.end !== undefined ? ex.end : item.end,
    status: rec ? (ex.status || 'pending') : (item.status || 'pending'),
  };
}

// Devuelve las apariciones (ocurrencias) de los elementos con fecha dentro de [from, to]
export function expand(items, from, to) {
  const out = [];
  for (const it of items) {
    if (it.deleted || !it.date) continue;
    if (!isRecurring(it)) {
      const o = occFrom(it, it.date);
      if (o.endDate >= from && o.date <= to) out.push(o);
      continue;
    }
    const ex = it.exceptions || {};
    // rango ampliado por si una repetición se movió dentro del rango desde fuera
    const lo = from < it.date ? it.date : addDays(from, -1);
    let guard = 0;
    for (let d = lo; d <= to && guard < 1200; d = addDays(d, 1), guard++) {
      if (!matchesRule(it, d)) continue;
      const e = ex[d];
      if (e && e.deleted) continue;
      const o = occFrom(it, d);
      if (o.date >= from && o.date <= to) out.push(o);
    }
    // repeticiones movidas desde fuera del rango
    for (const [orig, e] of Object.entries(ex)) {
      if (e.deleted || !e.date) continue;
      if ((orig < lo || orig > to) && e.date >= from && e.date <= to && matchesRule(it, orig)) out.push(occFrom(it, orig));
    }
  }
  return out.sort(cmpOcc);
}

export function cmpOcc(a, b) {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1;
  const am = a.start ? toMin(a.start) : -1, bm = b.start ? toMin(b.start) : -1;
  return am - bm;
}

export function occDuration(o, fallback = 60) {
  if (o.start && o.end) { const d = toMin(o.end) - toMin(o.start); if (d > 0) return d; }
  return o.item.duration || fallback;
}
