// Planificación inteligente: huecos libres, «Reorganizar mi día» y aprendizaje de hábitos.
import { expand, toMin, fromMin, nowMin, today, addDays, diffDays, occDuration, isRecurring } from './dates.js';

const PRI_W = { urgent: 100, high: 60, medium: 30, low: 10, none: 15 };
const STEP = 15;
const roundUp = (m) => Math.ceil(m / STEP) * STEP;

// Aprende de lo que ya has hecho: duración media y hora habitual por categoría.
export function learnHabits(items) {
  const by = {};
  for (const it of items) {
    if (it.deleted || !it.categoryId || it.type === 'reminder' || !it.start || !it.end) continue;
    const d = toMin(it.end) - toMin(it.start); if (d <= 0) continue;
    const s = by[it.categoryId] || (by[it.categoryId] = { n: 0, dur: 0, hours: new Array(24).fill(0) });
    s.n++; s.dur += d; s.hours[Math.floor(toMin(it.start) / 60)]++;
  }
  const out = {};
  for (const [k, s] of Object.entries(by)) {
    const best = s.hours.indexOf(Math.max(...s.hours));
    out[k] = { avgDuration: Math.round(s.dur / s.n / STEP) * STEP || 60, preferredHour: best, samples: s.n };
  }
  return out;
}

export function estimatedDuration(item, habits) {
  if (item.duration) return item.duration;
  if (item.start && item.end) { const d = toMin(item.end) - toMin(item.start); if (d > 0) return d; }
  const h = habits[item.categoryId]; return h ? h.avgDuration : 60;
}

// Intervalos ocupados del día (en minutos) excluyendo los ids indicados
function busy(items, date, settings, excludeKeys = new Set()) {
  const occ = expand(items, date, date).filter((o) => o.start && o.item.type !== 'reminder' && o.status !== 'done' && !excludeKeys.has(o.key));
  const list = occ.map((o) => [toMin(o.start), toMin(o.start) + occDuration(o)]);
  for (const b of settings.breaks || []) if (b.start && b.end) list.push([toMin(b.start), toMin(b.end)]);
  return list.sort((a, b) => a[0] - b[0]);
}

export function freeSlots(items, date, settings, excludeKeys) {
  const buf = settings.bufferMin || 0;
  let from = settings.dayStart * 60; const to = settings.dayEnd * 60;
  if (date === today()) from = Math.max(from, roundUp(nowMin() + 5));
  const slots = []; let cur = from;
  for (const [s, e] of busy(items, date, settings, excludeKeys)) {
    if (s - buf > cur) slots.push([cur, Math.min(s - buf, to)]);
    cur = Math.max(cur, roundUp(e + buf));
  }
  if (cur < to) slots.push([cur, to]);
  return slots.filter(([s, e]) => e - s >= STEP);
}

export function loadMinutes(items, date) {
  return expand(items, date, date).filter((o) => o.item.type !== 'reminder' && o.start).reduce((a, o) => a + occDuration(o), 0);
}

function score(o, date, habits) {
  const it = o.item; let s = PRI_W[it.priority || 'none'];
  if (it.due) { const d = diffDays(date, it.due); s += d <= 0 ? 80 : d === 1 ? 50 : d <= 3 ? 25 : 0; }
  if (o.date < date) s += 20; // atrasada
  return s;
}

// Elige el mejor hueco: el que más se acerca a tu hora habitual para esa categoría
function pickSlot(slots, dur, pref) {
  let best = null;
  for (const [s, e] of slots) {
    if (e - s < dur) continue;
    let start = s;
    if (pref != null) { const p = pref * 60; start = Math.min(Math.max(s, p), e - dur); start = roundUp(start); if (start + dur > e) start = s; }
    const dist = pref == null ? start : Math.abs(start - pref * 60);
    if (!best || dist < best.dist) best = { start, end: start + dur, dist };
    if (pref == null) break;
  }
  return best;
}
function takeSlot(slots, start, end, buf) {
  const out = [];
  for (const [s, e] of slots) {
    if (end <= s || start >= e) { out.push([s, e]); continue; }
    if (start - buf - s >= STEP) out.push([s, start - buf]);
    if (e - (end + buf) >= STEP) out.push([roundUp(end + buf), e]);
  }
  return out;
}

// Tareas que necesitan sitio en un día concreto
export function pendingForDay(items, date) {
  const t = today();
  const res = []; const seen = new Set();
  const consider = (o) => { if (!seen.has(o.key)) { seen.add(o.key); res.push(o); } };
  for (const o of expand(items, addDays(date, -14), date)) {
    const it = o.item;
    if (it.type !== 'task' || o.status === 'done' || it.fixed) continue;
    if (o.date === date) {
      if (!o.start) consider(o); // sin hora asignada
      else if (date === t && toMin(o.start) + occDuration(o) <= nowMin()) consider(o); // ya pasó y no se hizo
    } else if (o.date < date && date === t) consider(o); // atrasadas de días anteriores
  }
  // tareas sin fecha con fecha límite próxima
  for (const it of items) if (!it.deleted && it.type === 'task' && !it.date && it.status !== 'done' && it.due && diffDays(date, it.due) <= 3)
    consider({ id: it.id, key: it.id, item: it, orig: null, recurring: false, date: null, start: null, end: null, status: it.status || 'pending' });
  return res;
}

// «Reorganizar mi día»: propone cambios, nunca los aplica por sí solo.
export function reorganizeDay(items, date, settings) {
  const habits = learnHabits(items);
  const cands = pendingForDay(items, date).sort((a, b) => score(b, date, habits) - score(a, date, habits));
  const exclude = new Set(cands.map((o) => o.key));
  const capacity = (settings.maxLoadHours || 8) * 60;
  let load = loadMinutes(items, date) - cands.filter((o) => o.date === date && o.start).reduce((a, o) => a + occDuration(o), 0);
  let slots = freeSlots(items, date, settings, exclude);
  const nextSlots = {}; const nextLoad = {};
  const proposals = [];
  for (const o of cands) {
    const dur = estimatedDuration(o.item, habits);
    const pref = habits[o.item.categoryId]?.preferredHour;
    let placed = null;
    if (load + dur <= capacity || o.item.priority === 'urgent') {
      const p = pickSlot(slots, dur, pref);
      if (p) { placed = { date, start: fromMin(p.start), end: fromMin(p.end) }; slots = takeSlot(slots, p.start, p.end, settings.bufferMin || 0); load += dur; }
    }
    let reason;
    if (!placed) {
      // pasar a los días siguientes, sin superar la fecha límite
      for (let i = 1; i <= 7 && !placed; i++) {
        const d = addDays(date, i);
        if (o.item.due && d > o.item.due && i > 1) break;
        if (!nextSlots[d]) { nextSlots[d] = freeSlots(items, d, settings, exclude); nextLoad[d] = loadMinutes(items, d); }
        if (nextLoad[d] + dur > capacity) continue;
        const p = pickSlot(nextSlots[d], dur, pref);
        if (p) { placed = { date: d, start: fromMin(p.start), end: fromMin(p.end) }; nextSlots[d] = takeSlot(nextSlots[d], p.start, p.end, settings.bufferMin || 0); nextLoad[d] += dur; }
      }
      reason = placed ? (load + dur > capacity ? 'Tu día ya está muy cargado' : 'No queda hueco libre hoy') : 'No he encontrado hueco en los próximos 7 días';
    } else {
      reason = o.date && o.date < date ? 'Estaba atrasada' : !o.start ? 'No tenía hora asignada' : 'No se completó a su hora';
    }
    if (o.item.due && placed && placed.date > o.item.due) reason += ' · ojo: supera la fecha límite';
    proposals.push({ occ: o, from: { date: o.date, start: o.start, end: o.end }, to: placed, duration: dur, reason, accept: !!placed });
  }
  const totalHours = Math.round((loadMinutes(items, date)) / 6) / 10;
  return { proposals, overloaded: loadMinutes(items, date) > capacity, totalHours, capacityHours: capacity / 60 };
}

// Propone 3 huecos para una tarea concreta (botón «Buscar hueco»)
export function suggestSlots(items, occ, settings, fromDate = today(), count = 3) {
  const habits = learnHabits(items);
  const dur = estimatedDuration(occ.item, habits);
  const pref = habits[occ.item.categoryId]?.preferredHour;
  const exclude = new Set([occ.key]);
  const out = [];
  for (let i = 0; i < 14 && out.length < count; i++) {
    const d = addDays(fromDate, i);
    if (occ.item.due && d > occ.item.due && out.length) break;
    const slots = freeSlots(items, d, settings, exclude);
    const p = pickSlot(slots, dur, pref);
    if (p) out.push({ date: d, start: fromMin(p.start), end: fromMin(p.end) });
  }
  return { duration: dur, slots: out };
}

export { isRecurring };
