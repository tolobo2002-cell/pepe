import { store, uid, hasBackend, DEFAULT_SETTINGS } from './store.js';
import * as D from './dates.js';
import { parseQuick } from './parse.js';
import { reorganizeDay, suggestSlots, learnHabits, pendingForDay, loadMinutes, estimatedDuration } from './planner.js';
import { reschedule, enablePush, disablePush, notifSupport, testNotification } from './notify.js';
import { CONFIG } from './config.js';

const { toMin, fromMin, today, addDays } = D;
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- iconos ----------
const P = {
  home: '<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M10 20v-5h4v5"/>',
  cal: '<rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M3 9.5h18M8 3v3M16 3v3"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  tasks: '<rect x="3.5" y="3.5" width="17" height="17" rx="4"/><path d="m8 12 3 3 5-6"/>',
  bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  more: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  magic: '<path d="m4 20 10-10M14 6l1-3 1 3 3 1-3 1-1 3-1-3-3-1zM19 13l.6 1.4L21 15l-1.4.6L19 17l-.6-1.4L17 15l1.4-.6z"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  repeat: '<path d="M17 2.5 20.5 6 17 9.5"/><path d="M3.5 11V9.5A3.5 3.5 0 0 1 7 6h13.5M7 21.5 3.5 18 7 14.5"/><path d="M20.5 13v1.5A3.5 3.5 0 0 1 17 18H3.5"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M5.5 7l1 12.5A1.5 1.5 0 0 0 8 21h8a1.5 1.5 0 0 0 1.5-1.5L18.5 7M9 7V4.5A1 1 0 0 1 10 3.5h4a1 1 0 0 1 1 1V7"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  snooze: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 1.5M5 3 2 6M19 3l3 3"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  pin: '<path d="M12 17v5M9 3h6l-1 6 4 3v2H6v-2l4-3z"/>',
  warn: '<path d="M12 4 2.5 20h19z"/><path d="M12 10v4.5M12 17.5v.01"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  logo: '<rect x="3.5" y="4.5" width="17" height="16" rx="3.5"/><path d="M3.5 9.5h17M8 14.5l2.5 2.5 5-5"/>',
};
const I = (n, c = 'i') => `<svg class="${c}" viewBox="0 0 24 24" aria-hidden="true">${P[n]}</svg>`;

// ---------- etiquetas ----------
const PRI = { urgent: 'Urgente', high: 'Importante', medium: 'Media', low: 'Secundaria', none: 'Sin prioridad' };
const PRI_COLOR = { urgent: 'var(--red)', high: 'var(--orange)', medium: 'var(--yellow)', low: 'var(--gray)', none: 'var(--gray)' };
const TYPE = { task: 'Tarea', event: 'Evento', reminder: 'Recordatorio' };
const STATUS = { pending: 'Pendiente', progress: 'En curso', done: 'Completada' };
const ALERTS = [[0, 'A la hora'], [5, '5 min'], [15, '15 min'], [30, '30 min'], [60, '1 hora'], [1440, '1 día']];
const FREQ = { none: 'No se repite', daily: 'Cada día', weekly: 'Cada semana', monthly: 'Cada mes' };
const WD = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

// ---------- estado de la interfaz ----------
const ui = {
  view: 'inicio', cal: 'week', cursor: today(), monthSel: today(),
  taskTab: 'pending', remTab: 'pending', fCats: new Set(), fPri: new Set(), q: '',
};
try { const saved = JSON.parse(localStorage.getItem('pm:ui') || '{}'); if (saved.cal) ui.cal = saved.cal; } catch { }
if (matchMedia('(max-width: 820px)').matches && !localStorage.getItem?.('pm:ui')) ui.cal = 'day';
const saveUi = () => { try { localStorage.setItem('pm:ui', JSON.stringify({ cal: ui.cal })); } catch { } };
const isMobile = () => matchMedia('(max-width: 820px)').matches;

// ---------- ayudas de datos ----------
const cat = (id) => store.category(id);
const catColor = (id) => cat(id)?.color || '#94A3B8';
function attention(o) {
  const it = o.item;
  if (o.status === 'done') return 'done';
  const order = ['none', 'low', 'medium', 'high', 'urgent'];
  let p = it.priority || 'none';
  const t = today();
  const late = it.type !== 'event' && ((o.date && o.date < t) || (it.due && it.due < t) || (o.date === t && o.end && toMin(o.end) < D.nowMin() && it.type === 'task'));
  if (late) return 'urgent';
  if (it.due) { const d = D.diffDays(t, it.due); const auto = d <= 0 ? 'urgent' : d <= 2 ? 'high' : null; if (auto && order.indexOf(auto) > order.indexOf(p)) p = auto; }
  return p;
}
function colorsFor(o) {
  const st = store.settings;
  if (o.status === 'done') return ['var(--green)', 'var(--green-bg)'];
  if (st.colorBy === 'priority') {
    const a = attention(o);
    if (a === 'none') return o.item.type === 'event' ? ['var(--blue)', 'var(--blue-bg)'] : ['var(--gray)', 'var(--gray-bg)'];
    const m = { urgent: 'red', high: 'orange', medium: 'yellow', low: 'gray' }[a];
    return [`var(--${m})`, `var(--${m}-bg)`];
  }
  const c = catColor(o.item.categoryId);
  return [c, `color-mix(in srgb, ${c} 15%, var(--bg))`];
}
const styleFor = (o) => { const [c, bg] = colorsFor(o); return `--c:${c};--c-bg:${bg}`; };
function priPill(o) {
  const a = attention(o);
  if (a === 'done') return '<span class="pill green">Hecha</span>';
  if (a === 'none') return '';
  const late = a === 'urgent' && o.item.priority !== 'urgent';
  return `<span class="pill ${a}">${late ? (o.item.due && o.item.due <= today() ? 'Vence ya' : 'Atrasada') : PRI[a]}</span>`;
}
function whenText(o) {
  if (!o.date) return o.item.due ? `Límite ${D.relDay(o.item.due).toLowerCase()}` : 'Sin fecha';
  let s = D.relDay(o.date);
  if (o.start) s += ` · ${o.start}${o.end && o.item.type !== 'reminder' ? '–' + o.end : ''}`;
  return s;
}
function findOcc(key) {
  const [id, orig] = key.split('@');
  const it = store.item(id); if (!it) return null;
  if (!orig) return D.expand([it], '0000-01-01', '9999-12-31')[0] || bareOcc(it);
  const ex = (it.exceptions || {})[orig] || {};
  return D.expand([it], ex.date || orig, ex.date || orig).find((o) => o.orig === orig) || bareOcc(it);
}
const bareOcc = (it) => ({ id: it.id, key: it.id, item: it, orig: it.date, recurring: D.isRecurring(it), date: it.date, endDate: it.endDate || it.date, start: it.start, end: it.end, status: it.status || 'pending' });
const snap = (it) => JSON.parse(JSON.stringify(it));
const matchesFilters = (o) => (!ui.fCats.size || ui.fCats.has(o.item.categoryId)) && (!ui.fPri.size || ui.fPri.has(o.item.priority || 'none'));

// Cambia una aparición: solo esta (en repetidas) o el elemento completo
function changeOcc(o, patch, scope = 'one') {
  const it = store.item(o.id); const before = snap(it);
  if (!o.recurring) { Object.assign(it, patch); if ('date' in patch && it.endDate && before.date) it.endDate = addDays(patch.date || before.date, D.diffDays(before.date, before.endDate)); if (patch.date === null) it.endDate = null; }
  else if (scope === 'one') {
    it.exceptions = it.exceptions || {};
    it.exceptions[o.orig] = { ...(it.exceptions[o.orig] || {}), ...patch };
  } else {
    const p = { ...patch };
    if (p.date && p.date !== o.date) { it.date = addDays(it.date, D.diffDays(o.date, p.date)); }
    delete p.date; Object.assign(it, p);
  }
  store.saveItem(it);
  return before;
}
function toggleDone(o, el) {
  const done = o.status !== 'done';
  const before = changeOcc(o, { status: done ? 'done' : 'pending' }, 'one');
  if (done) { toast('¡Hecho! Bien por ti.', () => restore([before]), true); if (el) { el.classList.add('on'); } }
}
function restore(snaps) { for (const s of snaps) store.saveItem(s); toast('Cambio deshecho'); }

// ---------- arranque ----------
const root = document.getElementById('root');
function applyTheme() { document.documentElement.dataset.theme = store.settings.theme || 'light'; }

async function boot() {
  store.init();
  if ('serviceWorker' in navigator && isSecureContext && !/claude|anthropic|usercontent/.test(location.hostname)) {
    try { await navigator.serviceWorker.register('./sw.js'); } catch (e) { console.warn('SW', e); }
    navigator.serviceWorker.addEventListener?.('message', (e) => handleAction(e.data));
  }
  if (hasBackend()) {
    const session = await store.currentSession();
    store.sb.auth.onAuthStateChange((ev, s) => {
      if (ev === 'SIGNED_OUT') { location.reload(); }
      if (ev === 'PASSWORD_RECOVERY') showNewPassword();
    });
    if (session) { await startApp(session.user); } else renderAuth();
  } else {
    await store.startLocal(); startShell();
  }
}

async function startApp(user) {
  startShell();
  await store.startUser(user);
  // primera vez con cuenta: traer lo creado en este dispositivo
  try {
    const local = JSON.parse(localStorage.getItem('pm:v1:local') || 'null');
    const mine = local?.items?.filter((i) => !i.example && !i.deleted) || [];
    if (mine.length && !store.items.length && !localStorage.getItem('pm:migrated')) {
      const catMap = {};
      for (const c of local.categories.filter((c) => !c.deleted)) { const ex = store.categories.find((x) => x.name === c.name); catMap[c.id] = ex ? ex.id : (store.saveCategory({ ...c }), c.id); }
      for (const i of mine) store.saveItem({ ...i, categoryId: catMap[i.categoryId] || i.categoryId });
      localStorage.setItem('pm:migrated', '1'); toast(`He pasado ${mine.length} actividades de este dispositivo a tu cuenta`);
    }
  } catch { }
}

let shellReady = false;
function startShell() {
  if (shellReady) return; shellReady = true;
  applyTheme();
  root.innerHTML = shellHTML();
  bindShell();
  store.addEventListener('change', () => { applyTheme(); render(); scheduleNotif(); });
  store.addEventListener('sync', renderSync);
  window.addEventListener('hashchange', () => { readHash(); render(); });
  readHash(); render(); scheduleNotif();
  handleUrlParams();
  setInterval(() => { if (document.visibilityState === 'visible' && !document.querySelector('.sheet') && !drag) render(); }, 60000);
}
let notifT; function scheduleNotif() { clearTimeout(notifT); notifT = setTimeout(reschedule, 1500); }

const VIEWS = { inicio: 'Inicio', calendario: 'Calendario', tareas: 'Tareas', recordatorios: 'Recordatorios', ajustes: 'Ajustes' };
function readHash() { const h = location.hash.slice(1); if (VIEWS[h]) ui.view = h; }
function go(v) { if (location.hash.slice(1) !== v) location.hash = v; else { ui.view = v; render(); } }

function shellHTML() {
  const nav = [['inicio', 'home'], ['calendario', 'cal'], ['tareas', 'tasks'], ['recordatorios', 'bell'], ['ajustes', 'gear']];
  return `<div id="app">
  <aside class="nav" aria-label="Menú">
    <div class="brand"><span class="brand-mark">${I('logo')}</span>Planing Me</div>
    ${nav.map(([v, ic]) => `<button class="nav-btn" data-go="${v}">${I(ic)}<span>${VIEWS[v]}</span>${v === 'tareas' ? '<span class="badge" id="nb-tasks"></span>' : v === 'recordatorios' ? '<span class="badge" id="nb-rem"></span>' : ''}</button>`).join('')}
    <div class="nav-spacer"></div>
    <div class="sync" id="sync"><span class="dot"></span><span class="txt"></span></div>
  </aside>
  <main class="main">
    <header class="topbar">
      <h1 id="title"></h1><div class="grow"></div>
      <div class="search ${isMobile() ? 'collapsed' : ''}" id="search">${I('search')}<input id="q" type="search" placeholder="Buscar tareas y eventos" aria-label="Buscar" autocomplete="off"><div class="search-results" id="results" hidden></div></div>
      <button class="icon-btn m-only" data-go="ajustes" aria-label="Ajustes">${I('gear')}</button>
      ${CONFIG.assistant ? `<button class="btn assist-btn" id="assist" aria-label="Asistente">${I('magic')}<span>Asistente</span></button>` : ''}
    </header>
    <section class="view" id="view"></section>
  </main>
  <nav class="tabbar" aria-label="Secciones">
    <button data-go="inicio">${I('home')}<span>Inicio</span></button>
    <button data-go="calendario">${I('cal')}<span>Calendario</span></button>
    <button class="tab-add" id="tabadd" aria-label="Añadir">${I('plus')}</button>
    <button data-go="tareas">${I('tasks')}<span>Tareas</span><i class="tab-badge" id="tb-tasks" hidden></i></button>
    <button data-go="recordatorios">${I('bell')}<span>Avisos</span><i class="tab-badge" id="tb-rem" hidden></i></button>
  </nav>
  <button class="fab" id="fab" aria-label="Añadir">${I('plus')}</button>
  <div class="toasts" id="toasts" aria-live="polite"></div>
</div>`;
}

function bindShell() {
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-go]'); if (g) { go(g.dataset.go); return; }
  });
  $('#fab').addEventListener('click', () => quickAdd(ctxDefaults()));
  $('#tabadd').addEventListener('click', () => { navigator.vibrate?.(8); quickAdd(ctxDefaults()); });
  $('#assist')?.addEventListener('click', openAssistant);
  const q = $('#q'), sbox = $('#search');
  q.addEventListener('focus', () => sbox.classList.remove('collapsed'));
  q.addEventListener('blur', () => setTimeout(() => { if (!q.value && isMobile()) sbox.classList.add('collapsed'); $('#results').hidden = true; }, 200));
  q.addEventListener('input', () => { ui.q = q.value.trim(); renderSearch(); });
  q.addEventListener('keydown', (e) => { if (e.key === 'Escape') { q.value = ''; ui.q = ''; q.blur(); } });
  document.addEventListener('keydown', (e) => {
    if (document.querySelector('.sheet')) return;
    const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
    if (typing) return;
    if (e.key === 'n' || e.key === 'N') { e.preventDefault(); quickAdd(ctxDefaults()); }
    if (e.key === '/') { e.preventDefault(); q.focus(); }
    if (ui.view === 'calendario') { if (e.key === 'ArrowLeft') shift(-1); if (e.key === 'ArrowRight') shift(1); if (e.key === 't') { ui.cursor = today(); render(); } }
  });
}
function ctxDefaults() {
  if (ui.view === 'calendario') return { date: ui.cal === 'month' ? ui.monthSel : ui.cursor };
  if (ui.view === 'recordatorios') return { type: 'reminder' };
  return {};
}

function renderSync() {
  const el = $('#sync'); if (!el) return;
  let s = store.mode === 'local' ? 'local' : !navigator.onLine ? 'offline' : store.syncState;
  const txt = { local: 'Guardado en este dispositivo', offline: 'Sin conexión · se guarda y sincroniza luego', syncing: 'Sincronizando…', ok: 'Sincronizado', error: 'Error al sincronizar, reintentando', idle: 'Sincronizado' }[s];
  el.dataset.s = s; el.querySelector('.txt').textContent = txt;
}
window.addEventListener('online', renderSync); window.addEventListener('offline', renderSync);

// ---------- render principal ----------
function render() {
  const v = $('#view'); if (!v) return;
  $$('[data-go]').forEach((b) => { if (b.closest('.view')) return; if (b.dataset.go === ui.view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  $('#title').textContent = ui.view === 'inicio' ? 'Inicio' : VIEWS[ui.view];
  v.className = 'view' + (ui.view === 'calendario' ? ' cal-view' : '');
  const scroll = v.scrollTop;
  if (ui.view === 'inicio') v.innerHTML = homeHTML();
  else if (ui.view === 'calendario') renderCalendar(v);
  else if (ui.view === 'tareas') v.innerHTML = tasksHTML();
  else if (ui.view === 'recordatorios') v.innerHTML = remindersHTML();
  else if (ui.view === 'ajustes') v.innerHTML = settingsHTML();
  if (ui.view !== 'calendario') v.scrollTop = ui._lastView === ui.view ? scroll : 0;
  ui._lastView = ui.view;
  bindView(v);
  renderBadges(); renderSync();
  if (ui.q) renderSearch();
}

function renderBadges() {
  const t = today();
  const late = store.items.filter((i) => i.type === 'task').length ? D.expand(store.items.filter((i) => i.type === 'task'), addDays(t, -30), t).filter((o) => o.status !== 'done' && attention(o) === 'urgent').length : 0;
  const nb = $('#nb-tasks'); if (nb) { nb.textContent = late || ''; nb.className = 'badge' + (late ? ' red' : ''); nb.hidden = !late; }
  const rem = D.expand(store.items.filter((i) => i.type === 'reminder'), addDays(t, -30), t).filter((o) => o.status !== 'done' && D.dateTime(o.date, o.start) < new Date()).length;
  const nr = $('#nb-rem'); if (nr) { nr.textContent = rem || ''; nr.hidden = !rem; }
  const tb = $('#tb-tasks'); if (tb) tb.hidden = !late; const tr = $('#tb-rem'); if (tr) tr.hidden = !rem;
}

// ---------- fila reutilizable ----------
function rowHTML(o, opts = {}) {
  const it = o.item; const done = o.status === 'done';
  const now = o.date === today() && o.start && o.end && toMin(o.start) <= D.nowMin() && toMin(o.end) > D.nowMin();
  const c = cat(it.categoryId);
  const check = it.type !== 'event' || opts.checkEvents ? `<button class="check ${it.type === 'reminder' ? 'round' : ''} ${done ? 'on' : ''}" data-done="${o.key}" aria-label="${done ? 'Marcar como pendiente' : 'Marcar como hecha'}">${I('check')}</button>` : '';
  const time = opts.time ? `<div class="time">${o.start || '<small>Todo el día</small>'}${o.end && it.type !== 'reminder' ? `<small>${o.end}</small>` : ''}</div>` : '';
  const meta = [];
  if (opts.when) meta.push(`<span class="when ${attention(o) === 'urgent' && !done && o.date && o.date < today() ? 'late' : ''}">${esc(whenText(o))}</span>`);
  if (c) meta.push(`<span style="display:inline-flex;align-items:center;gap:5px"><i class="cat-dot" style="background:${c.color}"></i>${esc(c.name)}</span>`);
  if (o.recurring) meta.push(`<span title="Se repite" style="display:inline-flex">${I('repeat', 'i').replace('class="i"', 'class="i" style="width:14px;height:14px"')}</span>`);
  if (it.status === 'progress' && !done) meta.push('<span class="pill blue">En curso</span>');
  if (it.due && it.type === 'task' && !done && !opts.when) meta.push(`<span>Límite ${esc(D.relDay(it.due).toLowerCase())}</span>`);
  const sn = (it.snooze || {})[o.orig]; if (sn && new Date(sn) > new Date()) meta.push(`<span class="pill muted">Pospuesto a las ${new Date(sn).toTimeString().slice(0, 5)}</span>`);
  if (it.example) meta.push('<span class="pill muted">Ejemplo</span>');
  const swipe = it.type !== 'event' && opts.actions !== false;
  return `${swipe ? `<div class="swipe" data-swipe="${o.key}"><span class="sw-bg sw-done">${I('check')}${done ? 'Pendiente' : 'Hecho'}</span><span class="sw-bg sw-later">Mañana${I('arrow')}</span>` : ''}<div class="row ${opts.cls || ''} ${done ? 'done' : ''} ${now ? 'now' : ''}" data-open="${o.key}">
    ${time}<span class="bar" style="background:${colorsFor(o)[0]}"></span>${check}
    <div class="body"><div class="title">${esc(it.title)}</div><div class="meta">${meta.join('')}${priPill(o)}</div></div>
    ${opts.actions !== false ? `<div class="actions">${opts.extra || ''}<button class="icon-btn" data-menu="${o.key}" aria-label="Más opciones">${I('more')}</button></div>` : ''}
  </div>${swipe ? '</div>' : ''}`;
}

// ---------- INICIO ----------
function homeHTML() {
  const t = today(); const st = store.settings;
  const h = new Date().getHours();
  const saludo = h < 6 ? 'Buenas noches' : h < 13 ? 'Buenos días' : h < 21 ? 'Buenas tardes' : 'Buenas noches';
  const name = st.name ? `, ${esc(st.name)}` : '';
  const todayOcc = D.expand(store.items, t, t).filter((o) => o.item.type !== 'reminder');
  const todayTasks = todayOcc.filter((o) => o.item.type === 'task');
  const doneN = todayTasks.filter((o) => o.status === 'done').length;
  const pct = todayTasks.length ? Math.round((doneN / todayTasks.length) * 100) : 0;
  const allTasks = D.expand(store.items.filter((i) => i.type === 'task'), addDays(t, -30), addDays(t, 30)).concat(store.items.filter((i) => i.type === 'task' && !i.date).map(bareOcc));
  const pendingN = allTasks.filter((o) => o.status !== 'done' && (!o.date || o.date <= addDays(t, 7))).length;
  const rems = D.expand(store.items.filter((i) => i.type === 'reminder'), addDays(t, -7), addDays(t, 7)).filter((o) => o.status !== 'done');
  const toFix = pendingForDay(store.items, t);
  const late = toFix.filter((o) => o.date && (o.date < t || o.start)).length;
  const loadH = loadMinutes(store.items, t) / 60;
  const over = loadH > (st.maxLoadHours || 8);
  const upcoming = D.expand(store.items, addDays(t, 1), addDays(t, 7)).filter((o) => o.item.type !== 'reminder' && o.status !== 'done').slice(0, 6);
  const important = allTasks.filter((o) => o.status !== 'done' && ['urgent', 'high'].includes(attention(o))).sort((a, b) => (a.date || a.item.due || '9') < (b.date || b.item.due || '9') ? -1 : 1).slice(0, 5);
  const C = 2 * Math.PI * 26;
  const examples = store.items.some((i) => i.example);

  return `
  <div class="hello">
    <div><div class="date">${D.fmtLong(t)}</div><h2>${saludo}${name}</h2></div>
    <div class="quick-row">
      <button class="btn" data-new="task">${I('tasks')}Tarea</button>
      <button class="btn" data-new="event">${I('cal')}Evento</button>
      <button class="btn" data-new="reminder">${I('bell')}Recordatorio</button>
      <button class="btn primary" data-reorg="${t}">${I('magic')}Reorganizar mi día</button>
    </div>
  </div>
  ${examples ? `<div class="banner"><span class="t">Estás viendo <b>actividades de ejemplo</b> para que pruebes la app. Bórralas cuando quieras empezar con lo tuyo.</span><button class="btn sm" data-clear-examples>Borrar ejemplos</button></div>` : ''}
  ${late || over ? `<div class="alert-bar">${I('warn')}<div class="t">${late ? `<b>${late} ${late === 1 ? 'tarea se ha quedado' : 'tareas se han quedado'} sin hacer</b> a su hora o sin hueco asignado. ` : ''}${over ? `Hoy tienes <b>${loadH.toFixed(1).replace('.', ',')} h</b> planificadas, más de tu máximo de ${st.maxLoadHours} h.` : ''} Puedo proponerte una nueva distribución.</div><button class="btn sm primary" data-reorg="${t}">Ver propuesta</button></div>` : ''}
  <div class="stats">
    <div class="stat ring"><svg viewBox="0 0 64 64"><circle class="track" cx="32" cy="32" r="26"/><circle class="bar" cx="32" cy="32" r="26" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - pct / 100)}"/></svg>
      <div><div class="k">Tareas de hoy hechas</div><div class="v">${pct}<small>%</small></div><div class="k">${doneN} de ${todayTasks.length}</div></div></div>
    <button class="stat" data-go="tareas"><span class="k">Pendientes</span><span class="v">${pendingN}</span><span class="k">próximos 7 días</span></button>
    <button class="stat" data-go="calendario"><span class="k">Actividades hoy</span><span class="v">${todayOcc.length}</span><span class="k">${loadH ? D.fmtDur(Math.round(loadH * 60)) + ' ocupadas' : 'día libre'}</span></button>
    <button class="stat" data-go="recordatorios"><span class="k">Recordatorios</span><span class="v">${rems.length}</span><span class="k">activos</span></button>
  </div>
  <div class="dash-grid">
    <div>
      <div class="section-title"><h2>Tu día</h2><button class="link" data-cal-day="${t}">Ver en el calendario</button></div>
      <div class="agenda">${todayOcc.length ? todayOcc.map((o) => rowHTML(o, { time: true })).join('') : `<div class="empty">No tienes nada planificado para hoy. Pulsa <b>+</b> para añadir algo.</div>`}</div>
      ${rems.filter((o) => o.date === t).length ? `<div class="section-title"><h2>Recordatorios de hoy</h2></div><div class="agenda">${rems.filter((o) => o.date === t).map((o) => rowHTML(o, { time: true, extra: snoozeBtn(o) })).join('')}</div>` : ''}
    </div>
    <div>
      <div class="section-title"><h2>Importante</h2><button class="link" data-go="tareas">Todas las tareas</button></div>
      <div class="agenda">${important.length ? important.map((o) => rowHTML(o, { when: true, actions: false })).join('') : '<div class="empty">Nada urgente. Buen trabajo.</div>'}</div>
      <div class="section-title"><h2>Próximos días</h2></div>
      <div class="agenda">${upcoming.length ? upcoming.map((o) => rowHTML(o, { when: true, actions: false })).join('') : '<div class="empty">Sin compromisos en los próximos 7 días.</div>'}</div>
      ${rems.filter((o) => o.date !== t).length ? `<div class="section-title"><h2>Recordatorios</h2><button class="link" data-go="recordatorios">Ver todos</button></div><div class="agenda">${rems.filter((o) => o.date !== t).slice(0, 4).map((o) => rowHTML(o, { when: true, actions: false })).join('')}</div>` : ''}
    </div>
  </div>`;
}
const snoozeBtn = (o) => o.status !== 'done' ? `<button class="icon-btn" data-snooze="${o.key}" aria-label="Posponer" title="Posponer">${I('snooze')}</button>` : '';

// ---------- CALENDARIO ----------
function shift(n) {
  if (ui.cal === 'day') ui.cursor = addDays(ui.cursor, n);
  else if (ui.cal === 'week') ui.cursor = addDays(ui.cursor, 7 * n);
  else { ui.cursor = D.addMonths(D.startOfMonth(ui.cursor), n); ui.monthSel = ui.cursor; }
  render();
}
function calTitle() {
  if (ui.cal === 'day') return D.fmtLong(ui.cursor);
  if (ui.cal === 'week') {
    const a = D.startOfWeek(ui.cursor), b = addDays(a, 6); const pa = D.parseDate(a), pb = D.parseDate(b);
    return pa.getMonth() === pb.getMonth() ? `${pa.getDate()} – ${pb.getDate()} ${D.MONTHS[pb.getMonth()]} ${pb.getFullYear()}` : `${pa.getDate()} ${D.MONTHS[pa.getMonth()].slice(0, 3)} – ${pb.getDate()} ${D.MONTHS[pb.getMonth()].slice(0, 3)} ${pb.getFullYear()}`;
  }
  return D.fmtMonth(ui.cursor);
}
function filterChips() {
  return `<div class="cal-filters">${store.categories.map((c) => `<button class="chip" data-fcat="${c.id}" aria-pressed="${ui.fCats.has(c.id)}"><i class="cat-dot" style="background:${c.color}"></i>${esc(c.name)}</button>`).join('')}
  ${['urgent', 'high', 'medium', 'low'].map((p) => `<button class="chip" data-fpri="${p}" aria-pressed="${ui.fPri.has(p)}"><i class="cat-dot" style="background:${PRI_COLOR[p]}"></i>${PRI[p]}</button>`).join('')}</div>`;
}
function renderCalendar(v) {
  const nf = ui.fCats.size + ui.fPri.size;
  v.innerHTML = `<div class="cal-head">
    <h2 data-gotoday title="Volver a hoy" style="cursor:pointer">${calTitle()}</h2>
    <button class="icon-btn m-only filt-btn ${nf ? 'on' : ''}" data-togglefilters aria-label="Filtros">${I('filter')}${nf ? `<i class="tab-badge n">${nf}</i>` : ''}</button>
    <button class="btn sm" data-today>Hoy</button>
    <button class="icon-btn" data-shift="-1" aria-label="Anterior">${I('left')}</button><button class="icon-btn" data-shift="1" aria-label="Siguiente">${I('right')}</button>
    <div class="grow"></div>
    ${ui.cal === 'day' ? `<button class="btn sm" data-reorg="${ui.cursor}">${I('magic')}<span>Reorganizar</span></button>` : ''}
    <div class="seg" role="group" aria-label="Vista">${[['day', 'Día'], ['week', 'Semana'], ['month', 'Mes']].map(([k, l]) => `<button data-calmode="${k}" aria-pressed="${ui.cal === k}">${l}</button>`).join('')}</div>
  </div><div class="filters-wrap ${ui.showFilters ? 'open' : ''}">${filterChips()}</div>${ui.cal === 'day' ? dayStripHTML() : ''}<div id="calbody" style="flex:1;min-height:0;display:flex;flex-direction:column"></div>`;
  const body = $('#calbody', v);
  if (ui.cal === 'month') body.innerHTML = monthHTML();
  else { body.innerHTML = timeGridHTML(ui.cal === 'day' ? [ui.cursor] : Array.from({ length: 7 }, (_, i) => addDays(D.startOfWeek(ui.cursor), i))); positionGrid(body); }
}

function dayStripHTML() {
  const t = today(); const start = D.startOfWeek(ui.cursor); const max = store.settings.maxLoadHours || 8;
  return `<div class="daystrip" id="daystrip">${Array.from({ length: 7 }, (_, i) => {
    const d = addDays(start, i); const pd = D.parseDate(d); const load = loadMinutes(store.items, d) / 60;
    const n = D.expand(store.items, d, d).length;
    return `<button class="ds ${d === ui.cursor ? 'sel' : ''} ${d === t ? 'today' : ''}" data-pickday="${d}"><span class="dn">${WD[i]}</span><span class="dd">${pd.getDate()}</span><i class="${load > max ? 'over' : n ? 'some' : ''}"></i></button>`;
  }).join('')}</div>`;
}

function layoutColumn(list) {
  // reparte en columnas los eventos que se solapan
  const evs = list.map((o) => ({ o, s: toMin(o.start), e: Math.max(toMin(o.start) + 20, toMin(o.start) + D.occDuration(o, 30)) })).sort((a, b) => a.s - b.s || b.e - a.e);
  let cluster = [], end = -1; const out = [];
  const flush = () => { const cols = []; for (const ev of cluster) { let c = cols.findIndex((ce) => ce <= ev.s); if (c < 0) { c = cols.length; cols.push(0); } cols[c] = ev.e; ev.col = c; } cluster.forEach((ev) => (ev.cols = cols.length)); out.push(...cluster); cluster = []; };
  for (const ev of evs) { if (ev.s >= end && cluster.length) flush(); cluster.push(ev); end = Math.max(end, ev.e); }
  if (cluster.length) flush();
  return out;
}

function timeGridHTML(days) {
  const t = today(); const st = store.settings;
  const occ = D.expand(store.items, days[0], days[days.length - 1]).filter(matchesFilters);
  const H = 56;
  const hdr = days.map((d) => {
    const load = loadMinutes(store.items, d) / 60, max = st.maxLoadHours || 8;
    const pd = D.parseDate(d);
    return `<div class="hdr ${d === t ? 'today' : ''}" data-cal-day="${d}" title="${load.toFixed(1)} h planificadas"><div class="dn">${D.DAY_SHORT[pd.getDay()]}</div><div class="dd">${pd.getDate()}</div><div class="load"><i class="${load > max ? 'over' : load > max * 0.75 ? 'hi' : ''}" style="width:${Math.min(100, (load / max) * 100)}%"></i></div></div>`;
  }).join('');
  const allday = days.map((d) => `<div class="ad-cell" data-allday-date="${d}">${occ.filter((o) => o.date <= d && o.endDate >= d && !o.start).map((o) => `<div class="chipev ${o.status === 'done' ? 'done' : ''}" style="${styleFor(o)}" data-drag="${o.key}" data-open="${o.key}">${esc(o.item.title)}</div>`).join('')}</div>`).join('');
  const hours = Array.from({ length: 24 }, (_, h) => `<div>${h ? D.pad(h) + ':00' : ''}</div>`).join('');
  const cols = days.map((d) => {
    const list = occ.filter((o) => o.date === d && o.start);
    const wk = D.weekday(d) >= 6;
    const brk = (st.breaks || []).filter((b) => b.start && b.end).map((b) => `<div class="brk" style="top:${toMin(b.start) / 60 * H}px;height:${(toMin(b.end) - toMin(b.start)) / 60 * H}px" title="${esc(b.label)}"></div>`).join('');
    const evs = layoutColumn(list).map(({ o, s, e, col, cols }) => {
      const top = s / 60 * H, hgt = Math.max(18, (e - s) / 60 * H - 2);
      const a = attention(o);
      const flag = ['urgent', 'high'].includes(a) ? `<i class="flag" style="background:${PRI_COLOR[a]}"></i>` : '';
      return `<div class="ev ${hgt < 38 ? 'short' : ''} ${o.status === 'done' ? 'done' : ''} ${o.item.type === 'reminder' ? 'reminder' : ''}" style="${styleFor(o)};top:${top}px;height:${hgt}px;left:calc(${(col / cols) * 100}% + 2px);width:calc(${100 / cols}% - 5px);right:auto" data-drag="${o.key}" data-open="${o.key}">
        ${flag}<div class="t">${esc(o.item.title)}</div><div class="h">${o.start}${o.end && o.item.type !== 'reminder' ? '–' + o.end : ''}</div>${o.item.type !== 'reminder' ? '<div class="rs" data-resize></div>' : ''}</div>`;
    }).join('');
    const nowL = d === t ? `<div class="now-line" style="top:${D.nowMin() / 60 * H}px"></div>` : '';
    return `<div class="col ${d === t ? 'today' : ''} ${wk ? 'weekend' : ''}" data-col-date="${d}" style="height:${24 * H}px">${brk}${evs}${nowL}</div>`;
  }).join('');
  return `<div class="grid-wrap" id="gridwrap"><div class="tgrid" style="--cols:${days.length};--colmin:${days.length > 1 ? (isMobile() ? '44px' : '90px') : '0px'}">
    <div class="corner"></div>${hdr}
    <div class="ad-label">todo<br>el día</div>${allday}
    <div class="hours">${hours}</div>${cols}
  </div></div>`;
}
function positionGrid(body) {
  const w = $('#gridwrap', body); if (!w) return;
  const hdr = $('.hdr', w); if (hdr) w.querySelector('.tgrid').style.setProperty('--hdr-h', hdr.offsetHeight + 'px');
  const target = ui.cursor === today() || ui.cal === 'week' ? Math.max(store.settings.dayStart * 60, D.nowMin() - 90) : store.settings.dayStart * 60;
  if (ui._keepScroll != null) { w.scrollTop = ui._keepScroll; ui._keepScroll = null; }
  else w.scrollTop = Math.max(0, target / 60 * 56 - 10);
  // deslizar para cambiar de día/semana en el móvil
  let sx = 0, sy = 0, st = 0;
  w.addEventListener('touchstart', (e) => { const p = e.touches[0]; sx = p.clientX; sy = p.clientY; st = Date.now(); }, { passive: true });
  w.addEventListener('touchend', (e) => { if (drag) return; const p = e.changedTouches[0]; const dx = p.clientX - sx, dy = p.clientY - sy; if (Math.abs(dx) > 70 && Math.abs(dy) < 40 && Date.now() - st < 600 && ui.cal === 'day') shift(dx < 0 ? 1 : -1); }, { passive: true });
}

function monthHTML() {
  const t = today(); const first = D.startOfMonth(ui.cursor); const start = D.startOfWeek(first);
  const mobile = isMobile();
  const weeks = D.diffDays(start, addDays(first, D.daysInMonth(first) - 1)) >= 35 ? 6 : 5;
  const end = addDays(start, weeks * 7 - 1);
  const occ = D.expand(store.items, start, end).filter(matchesFilters);
  const max = store.settings.maxLoadHours || 8;
  const cells = Array.from({ length: weeks * 7 }, (_, i) => {
    const d = addDays(start, i); const list = occ.filter((o) => o.date <= d && o.endDate >= d);
    const load = loadMinutes(store.items, d) / 60;
    const lvl = load > max ? 4 : load > max * 0.75 ? 3 : load > max * 0.4 ? 2 : list.length ? 1 : 0;
    const show = list.slice(0, 3);
    return `<div class="mcell ${d.slice(0, 7) !== first.slice(0, 7) ? 'out' : ''} ${d === t ? 'today' : ''} ${mobile && d === ui.monthSel ? 'drop-on' : ''}" data-month-date="${d}">
      <span class="n">${D.parseDate(d).getDate()}</span>${lvl ? `<span class="heat l${lvl}" title="${list.length} actividades"><i></i><i></i><i></i></span>` : ''}
      ${show.map((o) => `<div class="chipev ${o.status === 'done' ? 'done' : ''}" style="${styleFor(o)}" data-drag="${o.key}" data-open="${o.key}">${o.start ? `<span class="num" style="opacity:.7">${o.start}</span> ` : ''}${esc(o.item.title)}</div>`).join('')}
      ${list.length > 3 ? `<span class="more">+${list.length - 3} más</span>` : ''}
      <span class="dots">${list.slice(0, 4).map((o) => `<i style="background:${colorsFor(o)[0]}"></i>`).join('')}</span>
    </div>`;
  }).join('');
  const sel = ui.monthSel;
  const selList = D.expand(store.items, sel, sel).filter(matchesFilters);
  return `<div class="month"><div class="wd">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map((d) => `<div>${d}</div>`).join('')}</div><div class="mgrid">${cells}</div>
    <div class="mobile-day"><div class="section-title" style="margin-top:4px"><h2 class="cap">${D.fmtLong(sel)}</h2><button class="link" data-cal-day="${sel}">Abrir día</button></div>
    <div class="agenda">${selList.length ? selList.map((o) => rowHTML(o, { time: true })).join('') : '<div class="empty">Día libre. Pulsa + para añadir algo.</div>'}</div></div></div>`;
}

// ---------- TAREAS ----------
function taskOccurrences() {
  const t = today();
  const tasks = store.items.filter((i) => i.type === 'task');
  const occ = D.expand(tasks, addDays(t, -30), addDays(t, 60));
  // de las repetidas solo mostramos atrasadas y próximas 7 días
  const list = occ.filter((o) => !o.recurring || o.date <= addDays(t, 7));
  for (const i of tasks) if (!i.date) list.push(bareOcc(i));
  return list.filter(matchesFilters).filter((o) => !ui.q || o.item.title.toLowerCase().includes(ui.q.toLowerCase()));
}
function tasksHTML() {
  const t = today(); const list = taskOccurrences();
  const pend = list.filter((o) => o.status !== 'done');
  const groups = [
    ['Atrasadas', (o) => (o.date && o.date < t) || (!o.date && o.item.due && o.item.due < t), 'red'],
    ['Hoy', (o) => o.date === t || (!o.date && o.item.due === t)],
    ['Mañana', (o) => o.date === addDays(t, 1)],
    ['Próximos 7 días', (o) => o.date > addDays(t, 1) && o.date <= addDays(t, 7)],
    ['Más adelante', (o) => o.date > addDays(t, 7)],
    ['Sin fecha', (o) => !o.date && !(o.item.due && o.item.due <= t)],
  ];
  const used = new Set();
  let html = `<div class="toolbar"><div class="seg">${[['pending', 'Pendientes'], ['done', 'Completadas'], ['all', 'Todas']].map(([k, l]) => `<button data-tasktab="${k}" aria-pressed="${ui.taskTab === k}">${l}</button>`).join('')}</div><div class="grow"></div>
    <button class="btn sm" data-reorg="${t}">${I('magic')}Reorganizar mi día</button><button class="icon-btn m-only filt-btn ${ui.fCats.size + ui.fPri.size ? 'on' : ''}" data-togglefilters aria-label="Filtros">${I('filter')}</button></div><div class="filters-wrap ${ui.showFilters ? 'open' : ''}">${filterChips().replace('cal-filters', 'chips list-filters" style="margin-top:8px')}</div>`;
  if (ui.taskTab !== 'done') {
    for (const [name, fn, cls] of groups) {
      const g = pend.filter((o) => !used.has(o.key) && fn(o)); g.forEach((o) => used.add(o.key));
      if (!g.length) continue;
      g.sort((a, b) => D.cmpOcc(a, b) || (['urgent', 'high', 'medium', 'low', 'none'].indexOf(a.item.priority) - ['urgent', 'high', 'medium', 'low', 'none'].indexOf(b.item.priority)));
      html += `<div class="group"><h3 class="${cls || ''}">${name} <span class="badge ${cls || ''}">${g.length}</span></h3><div class="agenda">${g.map((o) => rowHTML(o, { when: true, cls: 'task-row', extra: `<button class="icon-btn" data-slot="${o.key}" title="Buscar hueco" aria-label="Buscar hueco">${I('clock')}</button>` })).join('')}</div></div>`;
    }
    if (!pend.length) html += `<div class="empty" style="margin-top:20px">${ui.q || ui.fCats.size || ui.fPri.size ? 'No hay tareas con estos filtros.' : 'No tienes tareas pendientes. ¡Todo al día!'}</div>`;
  }
  if (ui.taskTab !== 'pending') {
    const done = list.filter((o) => o.status === 'done').sort((a, b) => D.cmpOcc(b, a)).slice(0, 60);
    html += `<div class="group"><h3>Completadas <span class="badge">${done.length}</span></h3><div class="agenda">${done.length ? done.map((o) => rowHTML(o, { when: true })).join('') : '<div class="empty">Aún no has completado tareas.</div>'}</div></div>`;
  }
  return html;
}

// ---------- RECORDATORIOS ----------
function remindersHTML() {
  const t = today(); const now = new Date();
  const occ = D.expand(store.items.filter((i) => i.type === 'reminder'), addDays(t, -60), addDays(t, 90)).filter(matchesFilters);
  const due = (o) => { const sn = (o.item.snooze || {})[o.orig]; return sn ? new Date(sn) : D.dateTime(o.date, o.start || '09:00'); };
  const pend = occ.filter((o) => o.status !== 'done' && due(o) >= now);
  const past = occ.filter((o) => o.status !== 'done' && due(o) < now).reverse();
  const done = occ.filter((o) => o.status === 'done').reverse();
  // de las repetidas mostramos solo la próxima en pendientes
  const seen = new Set(); const pendU = pend.filter((o) => { if (!o.recurring) return true; if (seen.has(o.id)) return false; seen.add(o.id); return true; });
  const tabs = [['pending', 'Pendientes', pendU.length], ['past', 'Pasados', past.length], ['done', 'Completados', done.length]];
  const list = ui.remTab === 'pending' ? pendU : ui.remTab === 'past' ? past : done;
  const label = (o) => { const it = o.item; const a = (it.alerts || []).filter((x) => x).map((x) => ALERTS.find((y) => y[0] === x)?.[1]).filter(Boolean); return [o.recurring ? FREQ[it.repeat.freq] : '', a.length ? 'Aviso ' + a.join(', ') + ' antes' : ''].filter(Boolean).join(' · '); };
  return `<div class="toolbar"><div class="seg">${tabs.map(([k, l, n]) => `<button data-remtab="${k}" aria-pressed="${ui.remTab === k}">${l}${n ? ` <span class="num" style="opacity:.6">${n}</span>` : ''}</button>`).join('')}</div><div class="grow"></div><button class="btn sm primary" data-new="reminder">${I('plus')}Nuevo recordatorio</button></div>
  <div class="agenda" style="margin-top:14px">${list.length ? list.map((o) => rowHTML(o, { when: true, extra: snoozeBtn(o) }).replace('<div class="meta">', `<div class="meta">${label(o) ? `<span>${esc(label(o))}</span>` : ''}`)).join('') : `<div class="empty">${ui.remTab === 'pending' ? 'No tienes recordatorios pendientes. Crea uno con el botón +.' : ui.remTab === 'past' ? 'Ningún recordatorio se ha quedado sin atender.' : 'Aquí aparecerán los recordatorios que marques como hechos.'}</div>`}</div>`;
}

// ---------- AJUSTES ----------
function settingsHTML() {
  const st = store.settings; const s = notifSupport();
  const habits = learnHabits(store.items);
  const pushOn = (() => { try { return localStorage.getItem('pm:push') === 'on'; } catch { return false; } })();
  const notifState = !s.notification ? (s.ios && !s.standalone ? 'Instala la app en la pantalla de inicio para activarlas' : 'No disponibles en este navegador') : s.permission === 'granted' ? (store.mode === 'cloud' && CONFIG.vapidPublicKey ? (pushOn ? 'Activadas: te llegarán aunque la app esté cerrada' : 'Permiso concedido. Pulsa «Activar» para recibirlas con la app cerrada') : 'Activadas mientras la app esté abierta') : s.permission === 'denied' ? 'Bloqueadas en el navegador' : 'Desactivadas';
  const sw = (k, v, lbl, sub) => `<div class="set-row"><div class="lbl"><b>${lbl}</b>${sub ? `<span>${sub}</span>` : ''}</div><label class="switch"><input type="checkbox" data-notif="${k}" ${v !== false ? 'checked' : ''} aria-label="${lbl}"><span></span></label></div>`;
  const hoursOpt = (sel, from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i).map((h) => `<option value="${h}" ${h === sel ? 'selected' : ''}>${D.pad(h)}:00</option>`).join('');
  return `<div class="settings">
  <div class="section-title"><h2>Perfil</h2></div>
  <div class="card set-card">
    <div class="set-row"><div class="lbl"><b>Tu nombre</b><span>Para saludarte en el inicio</span></div><input class="input sm" id="set-name" value="${esc(st.name)}" placeholder="Pepe" style="max-width:220px"></div>
    <div class="set-row"><div class="lbl"><b>Apariencia</b></div><div class="seg">${[['light', 'Claro'], ['dark', 'Oscuro'], ['auto', 'Automático']].map(([k, l]) => `<button data-theme="${k}" aria-pressed="${(st.theme || 'light') === k}">${l}</button>`).join('')}</div></div>
    <div class="set-row"><div class="lbl"><b>Colores en el calendario</b><span>Por categoría o por prioridad</span></div><div class="seg">${[['category', 'Categoría'], ['priority', 'Prioridad']].map(([k, l]) => `<button data-colorby="${k}" aria-pressed="${st.colorBy === k}">${l}</button>`).join('')}</div></div>
  </div>

  <div class="section-title"><h2>Categorías</h2><button class="link" data-addcat>+ Añadir categoría</button></div>
  <div class="card set-card">${store.categories.map((c) => `<div class="set-row"><input type="color" class="swatch" value="${c.color}" data-catcolor="${c.id}" aria-label="Color de ${esc(c.name)}"><input class="input" value="${esc(c.name)}" data-catname="${c.id}" style="flex:1;min-width:140px" aria-label="Nombre de la categoría"><span class="hint">${store.items.filter((i) => i.categoryId === c.id).length} act.</span><button class="icon-btn" data-delcat="${c.id}" aria-label="Eliminar categoría">${I('trash')}</button></div>`).join('')}</div>

  <div class="section-title"><h2>Notificaciones</h2></div>
  <div class="card set-card">
    <div class="set-row"><div class="lbl"><b>En este dispositivo</b><span>${notifState}</span></div>
      ${s.permission === 'granted' && (pushOn || !(store.mode === 'cloud' && CONFIG.vapidPublicKey)) ? `<button class="btn sm" data-testnotif>Probar</button>${pushOn ? '<button class="btn sm ghost" data-disablepush>Desactivar</button>' : ''}` : `<button class="btn sm primary" data-enablepush ${!s.notification ? 'disabled' : ''}>Activar</button>`}</div>
    ${sw('events', st.notif.events, 'Actividades programadas', 'Antes de cada evento o tarea con hora')}
    ${sw('important', st.notif.important, 'Tareas importantes', 'Urgentes e importantes, aunque no tengan hora')}
    ${sw('deadlines', st.notif.deadlines, 'Fechas límite', 'La víspera a las 19:00 y el mismo día a las 9:00')}
    ${sw('reminders', st.notif.reminders, 'Recordatorios')}
    ${sw('recurring', st.notif.recurring, 'Actividades que se repiten')}
    <div class="set-row"><div class="lbl"><b>Aviso por defecto</b><span>Al crear algo nuevo con hora</span></div><select class="input sm" id="set-alert">${ALERTS.map(([m, l]) => `<option value="${m}" ${st.defaultAlert === m ? 'selected' : ''}>${m ? l + ' antes' : l}</option>`).join('')}</select></div>
  </div>
  <div class="note" style="margin-top:10px"><b>iPhone y iPad:</b> las notificaciones solo funcionan si abres esta web en Safari, pulsas Compartir → <b>Añadir a pantalla de inicio</b> y abres la app desde ese icono (iOS 16.4 o posterior). <b>Android:</b> funcionan en Chrome, también instalándola. <b>Ordenador:</b> funcionan en Chrome, Edge, Firefox y Safari. Cada aviso se puede desactivar dentro de su actividad.</div>

  <div class="section-title"><h2>Planificación</h2></div>
  <div class="card set-card">
    <div class="set-row"><div class="lbl"><b>Tu jornada</b><span>Horas en las que se pueden proponer huecos</span></div><select class="input sm" id="set-ds">${hoursOpt(st.dayStart, 0, 12)}</select><span class="hint">a</span><select class="input sm" id="set-de">${hoursOpt(st.dayEnd, 13, 24)}</select></div>
    <div class="set-row"><div class="lbl"><b>Máximo de horas ocupadas al día</b><span>Por encima te avisaré de que vas sobrecargado</span></div><select class="input sm" id="set-max">${[4, 5, 6, 7, 8, 9, 10, 11, 12].map((h) => `<option ${st.maxLoadHours === h ? 'selected' : ''}>${h}</option>`).join('')}</select></div>
    <div class="set-row"><div class="lbl"><b>Margen entre actividades</b><span>Descanso mínimo al proponer huecos</span></div><select class="input sm" id="set-buf">${[0, 5, 10, 15, 30].map((m) => `<option value="${m}" ${st.bufferMin === m ? 'selected' : ''}>${m} min</option>`).join('')}</select></div>
    ${(st.breaks || []).map((b, i) => `<div class="set-row"><div class="lbl"><b>Descanso</b><span>Nunca se planificará nada aquí</span></div><input class="input sm" value="${esc(b.label)}" data-brk="${i}" data-k="label" style="width:110px" aria-label="Nombre del descanso"><input class="input sm" type="time" value="${b.start}" data-brk="${i}" data-k="start" aria-label="Inicio"><input class="input sm" type="time" value="${b.end}" data-brk="${i}" data-k="end" aria-label="Fin"><button class="icon-btn" data-delbrk="${i}" aria-label="Quitar descanso">${I('x')}</button></div>`).join('')}
    <div class="set-row"><button class="link" data-addbrk style="color:var(--accent);font-weight:600">+ Añadir descanso</button></div>
  </div>
  <div class="section-title"><h2>Lo que he aprendido de ti</h2></div>
  <div class="card set-card">${Object.keys(habits).length ? Object.entries(habits).map(([cid, h]) => cat(cid) ? `<div class="set-row"><i class="cat-dot" style="background:${catColor(cid)}"></i><div class="lbl"><b>${esc(cat(cid).name)}</b><span>Sueles dedicarle ${D.fmtDur(h.avgDuration)}, normalmente sobre las ${D.pad(h.preferredHour)}:00 (${h.samples} actividades)</span></div></div>` : '').join('') : '<div class="set-row"><span class="hint">Cuando tengas actividades con hora, aprenderé cuánto sueles dedicar a cada cosa y a qué horas, para proponerte huecos más realistas.</span></div>'}</div>

  <div class="section-title"><h2>Cuenta y datos</h2></div>
  <div class="card set-card">
    ${store.mode === 'cloud' ? `<div class="set-row"><div class="lbl"><b>${esc(store.user.email)}</b><span>Tus datos se guardan en tu cuenta y se sincronizan entre dispositivos</span></div><button class="btn sm" data-signout>Cerrar sesión</button></div>`
      : `<div class="set-row"><div class="lbl"><b>Sin cuenta</b><span>${hasBackend() ? 'Los datos solo están en este dispositivo. Crea una cuenta para tenerlos en el móvil y el ordenador.' : 'Versión de prueba: los datos se guardan solo en este dispositivo.'}</span></div>${hasBackend() ? '<button class="btn sm primary" data-login>Iniciar sesión</button>' : ''}</div>`}
    <div class="set-row"><div class="lbl"><b>Copia de seguridad</b><span>Descarga o recupera todos tus datos</span></div><button class="btn sm" data-export>Exportar</button><label class="btn sm">Importar<input type="file" accept="application/json" data-import hidden></label></div>
    ${store.items.some((i) => i.example) ? '<div class="set-row"><div class="lbl"><b>Actividades de ejemplo</b></div><button class="btn sm danger" data-clear-examples>Borrar ejemplos</button></div>' : ''}
  </div>
  <p class="hint" style="margin:18px 2px">Atajos: <b>N</b> nueva actividad · <b>/</b> buscar · <b>← →</b> moverte por el calendario · <b>T</b> volver a hoy</p>
  </div>`;
}

// ---------- eventos de cada vista ----------
function bindView(v) {
  v.onclick = (e) => {
    const t = e.target;
    const q = (s) => t.closest(s);
    let el;
    if ((el = q('[data-done]'))) { e.stopPropagation(); const o = findOcc(el.dataset.done); if (o) toggleDone(o, el); return; }
    if ((el = q('[data-menu]'))) { e.stopPropagation(); occMenu(findOcc(el.dataset.menu), el); return; }
    if ((el = q('[data-snooze]'))) { e.stopPropagation(); snoozeMenu(findOcc(el.dataset.snooze), el); return; }
    if ((el = q('[data-slot]'))) { e.stopPropagation(); slotFinder(findOcc(el.dataset.slot)); return; }
    if ((el = q('[data-reorg]'))) { reorgSheet(el.dataset.reorg); return; }
    if ((el = q('[data-new]'))) { quickAdd({ type: el.dataset.new }); return; }
    if ((el = q('[data-clear-examples]'))) { const snaps = store.items.filter((i) => i.example).map(snap); snaps.forEach((s) => store.deleteItem(s.id)); toast('Ejemplos borrados', () => restore(snaps)); return; }
    if ((el = q('[data-cal-day]'))) { ui.cal = 'day'; ui.cursor = el.dataset.calDay; saveUi(); go('calendario'); return; }
    if ((el = q('[data-pickday]'))) { ui.cursor = el.dataset.pickday; render(); return; }
    if ((el = q('[data-togglefilters]'))) { ui.showFilters = !ui.showFilters; render(); return; }
    if ((el = q('[data-today], [data-gotoday]'))) { ui.cursor = today(); ui.monthSel = today(); render(); return; }
    if ((el = q('[data-shift]'))) { shift(Number(el.dataset.shift)); return; }
    if ((el = q('[data-calmode]'))) { ui.cal = el.dataset.calmode; saveUi(); render(); return; }
    if ((el = q('[data-fcat]'))) { const id = el.dataset.fcat; ui.fCats.has(id) ? ui.fCats.delete(id) : ui.fCats.add(id); render(); return; }
    if ((el = q('[data-fpri]'))) { const id = el.dataset.fpri; ui.fPri.has(id) ? ui.fPri.delete(id) : ui.fPri.add(id); render(); return; }
    if ((el = q('[data-tasktab]'))) { ui.taskTab = el.dataset.tasktab; render(); return; }
    if ((el = q('[data-remtab]'))) { ui.remTab = el.dataset.remtab; render(); return; }
    if (justDragged) return;
    if ((el = q('[data-open]'))) { const o = findOcc(el.dataset.open); if (o) openEditor(o); return; }
    if ((el = q('[data-month-date]'))) { const d = el.dataset.monthDate; if (isMobile()) { ui.monthSel = d; render(); } else { ui.cal = 'day'; ui.cursor = d; saveUi(); render(); } return; }
    if ((el = q('[data-col-date]')) && t === el) {
      const r = el.getBoundingClientRect(); const m = Math.floor(((e.clientY - r.top) / 56) * 60 / 30) * 30;
      quickAdd({ date: el.dataset.colDate, start: fromMin(m), end: fromMin(m + 60), type: 'event' }); return;
    }
    if ((el = q('[data-allday-date]')) && t === el) { quickAdd({ date: el.dataset.alldayDate, type: 'task' }); return; }
    // ajustes
    if ((el = q('[data-theme]'))) { store.updateSettings({ theme: el.dataset.theme }); return; }
    if ((el = q('[data-colorby]'))) { store.updateSettings({ colorBy: el.dataset.colorby }); return; }
    if ((el = q('[data-addcat]'))) { const colors = ['#8B5CF6', '#F43F5E', '#84CC16', '#06B6D4', '#EAB308', '#A855F7']; store.saveCategory({ id: uid(), name: 'Nueva categoría', color: colors[store.categories.length % colors.length], position: store.categories.length }); setTimeout(() => { const ins = $$('[data-catname]'); ins[ins.length - 1]?.select(); }, 50); return; }
    if ((el = q('[data-delcat]'))) { deleteCategory(el.dataset.delcat); return; }
    if ((el = q('[data-addbrk]'))) { store.updateSettings({ breaks: [...(store.settings.breaks || []), { label: 'Descanso', start: '17:00', end: '17:30' }] }); return; }
    if ((el = q('[data-delbrk]'))) { const b = [...store.settings.breaks]; b.splice(Number(el.dataset.delbrk), 1); store.updateSettings({ breaks: b }); return; }
    if ((el = q('[data-enablepush]'))) { enablePush().then((m) => { toast(m === 'push' ? 'Notificaciones activadas en este dispositivo' : 'Notificaciones activadas mientras la app esté abierta'); render(); }).catch((err) => { toast(err.message); render(); }); return; }
    if ((el = q('[data-disablepush]'))) { disablePush().then(() => { toast('Notificaciones desactivadas en este dispositivo'); render(); }); return; }
    if ((el = q('[data-testnotif]'))) { testNotification(); return; }
    if ((el = q('[data-signout]'))) { store.signOut(); return; }
    if ((el = q('[data-login]'))) { renderAuth(); return; }
    if ((el = q('[data-export]'))) { exportData(); return; }
  };
  v.onchange = (e) => {
    const t = e.target;
    if (t.id === 'set-name') store.updateSettings({ name: t.value.trim() });
    if (t.id === 'set-alert') store.updateSettings({ defaultAlert: Number(t.value) });
    if (t.id === 'set-ds') store.updateSettings({ dayStart: Number(t.value) });
    if (t.id === 'set-de') store.updateSettings({ dayEnd: Number(t.value) });
    if (t.id === 'set-max') store.updateSettings({ maxLoadHours: Number(t.value) });
    if (t.id === 'set-buf') store.updateSettings({ bufferMin: Number(t.value) });
    if (t.dataset.notif) store.updateSettings({ notif: { ...store.settings.notif, [t.dataset.notif]: t.checked } });
    if (t.dataset.catcolor) { const c = cat(t.dataset.catcolor); store.saveCategory({ ...c, color: t.value }); }
    if (t.dataset.catname) { const c = cat(t.dataset.catname); if (t.value.trim()) store.saveCategory({ ...c, name: t.value.trim() }); }
    if (t.dataset.brk) { const b = store.settings.breaks.map((x) => ({ ...x })); b[Number(t.dataset.brk)][t.dataset.k] = t.value; store.updateSettings({ breaks: b }); }
    if (t.dataset.import !== undefined && t.files?.[0]) importData(t.files[0]);
  };
  bindDrag(v);
  bindSwipe(v);
}

// Deslizar una fila: a la derecha la marca como hecha, a la izquierda la pasa a mañana
function bindSwipe(v) {
  if (v._swipe) return; v._swipe = true;
  let st = null;
  v.addEventListener('touchstart', (e) => {
    const w = e.target.closest('[data-swipe]'); if (!w || e.target.closest('.actions')) return;
    const p = e.touches[0]; st = { w, row: w.querySelector('.row'), x: p.clientX, y: p.clientY, dx: 0, lock: null };
  }, { passive: true });
  v.addEventListener('touchmove', (e) => {
    if (!st) return; const p = e.touches[0]; const dx = p.clientX - st.x, dy = p.clientY - st.y;
    if (st.lock == null) { if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; st.lock = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; }
    if (st.lock !== 'x') return;
    e.preventDefault(); st.dx = Math.max(-140, Math.min(140, dx));
    st.row.style.transition = 'none'; st.row.style.transform = `translateX(${st.dx}px)`;
    st.w.classList.toggle('to-done', st.dx > 0); st.w.classList.toggle('to-later', st.dx < 0);
    st.w.classList.toggle('armed', Math.abs(st.dx) > 80);
  }, { passive: false });
  v.addEventListener('touchend', () => {
    if (!st) return; const { w, row, dx } = st; st = null;
    row.style.transition = ''; row.style.transform = '';
    w.classList.remove('armed');
    if (Math.abs(dx) < 80) { w.classList.remove('to-done', 'to-later'); return; }
    justDragged = true; setTimeout(() => (justDragged = false), 60);
    navigator.vibrate?.(12);
    const o = findOcc(w.dataset.swipe); if (!o) return;
    if (dx > 0) toggleDone(o);
    else moveTo(o, addDays(o.date && o.date > today() ? o.date : today(), 1), 'Pasada a mañana');
  });
}

// ---------- búsqueda ----------
function renderSearch() {
  const box = $('#results'); if (!box) return;
  if (!ui.q) { box.hidden = true; if (ui.view === 'tareas') render(); return; }
  const q = ui.q.toLowerCase();
  const t = today();
  const res = store.items.filter((i) => (i.title + ' ' + (i.notes || '') + ' ' + (cat(i.categoryId)?.name || '')).toLowerCase().includes(q)).slice(0, 30).map((it) => {
    if (!D.isRecurring(it)) return bareOcc(it);
    return D.expand([it], t, addDays(t, 60))[0] || bareOcc(it);
  });
  box.innerHTML = res.length ? res.map((o) => rowHTML(o, { when: true, actions: false })).join('') : '<div class="empty" style="border:0">Sin resultados para «' + esc(ui.q) + '»</div>';
  box.hidden = false;
  box.onclick = (e) => { const el = e.target.closest('[data-open]'); if (el) { const o = findOcc(el.dataset.open); box.hidden = true; if (o) openEditor(o); } };
}

// ---------- hojas (diálogos) ----------
function sheet({ title, body, foot, wide, onClose }) {
  const scrim = document.createElement('div'); scrim.className = 'scrim';
  const sh = document.createElement('div'); sh.className = 'sheet' + (wide ? ' wide' : ''); sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true');
  sh.innerHTML = `<div class="sheet-head"><h2>${title}</h2><button class="icon-btn" data-close aria-label="Cerrar">${I('x')}</button></div><div class="sheet-body">${body}</div>${foot ? `<div class="sheet-foot">${foot}</div>` : ''}`;
  document.body.append(scrim, sh);
  requestAnimationFrame(() => { scrim.classList.add('in'); sh.classList.add('in'); });
  const close = () => { scrim.classList.remove('in'); sh.classList.remove('in'); setTimeout(() => { scrim.remove(); sh.remove(); }, 220); document.removeEventListener('keydown', esck); onClose && onClose(); };
  const esck = (e) => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', esck);
  scrim.onclick = close; sh.querySelector('[data-close]').onclick = close;
  // deslizar hacia abajo para cerrar en móvil
  let y0 = null; const head = sh.querySelector('.sheet-head');
  head.addEventListener('touchstart', (e) => { y0 = e.touches[0].clientY; }, { passive: true });
  head.addEventListener('touchmove', (e) => { if (y0 == null) return; const dy = e.touches[0].clientY - y0; if (dy > 0) sh.style.transform = `translateY(${dy}px)`; }, { passive: true });
  head.addEventListener('touchend', (e) => { const dy = e.changedTouches[0].clientY - (y0 ?? 0); sh.style.transform = ''; y0 = null; if (dy > 90) close(); });
  return { el: sh, close };
}

function choose(title, text, options) {
  return new Promise((res) => {
    let done = false;
    const s = sheet({ title, body: `<p style="margin:0;color:var(--ink-2)">${text}</p>`, foot: `<div class="grow"></div>${options.map((o, i) => `<button class="btn ${o.cls || ''}" data-i="${i}">${o.label}</button>`).join('')}`, onClose: () => !done && res(null) });
    s.el.querySelectorAll('[data-i]').forEach((b) => (b.onclick = () => { done = true; res(options[Number(b.dataset.i)].value); s.close(); }));
  });
}

// ---------- AÑADIR RÁPIDO (< 10 s) ----------
function quickAdd(def = {}) {
  const st = store.settings;
  const draft = { type: def.type || 'task', date: def.date ?? today(), start: def.start || null, end: def.end || null, categoryId: def.categoryId || null, priority: 'none' };
  if (draft.type === 'reminder' && !draft.start) { const n = D.nowMin(); draft.start = fromMin(Math.min(23 * 60 + 30, Math.ceil((n + 30) / 30) * 30)); }
  let parsed = {}; let typed = false;
  const s = sheet({
    title: 'Añadir', body: `
    <input class="quick-input" id="qa-text" placeholder="${draft.type === 'reminder' ? 'Ej.: Pagar el alquiler el viernes a las 10' : 'Ej.: Gimnasio mañana a las 18:30'}" autocomplete="off" enterkeyhint="done" aria-label="¿Qué quieres añadir?">
    <div class="parsed" id="qa-parsed"></div>
    <div class="seg" id="qa-type" role="group" aria-label="Tipo">${Object.entries(TYPE).map(([k, l]) => `<button data-v="${k}">${l}</button>`).join('')}</div>
    <div class="field"><span class="l">Cuándo</span><div class="chips" id="qa-date"></div>
      <div class="fields-2" style="margin-top:4px"><input type="date" class="input" id="qa-d" aria-label="Fecha"><div style="display:flex;gap:6px"><input type="time" class="input" id="qa-s" aria-label="Hora de inicio" step="300"><input type="time" class="input" id="qa-e" aria-label="Hora de fin" step="300"></div></div></div>
    <div class="field"><span class="l">Categoría</span><div class="chips" id="qa-cat">${store.categories.map((c) => `<button class="chip" data-v="${c.id}"><i class="cat-dot" style="background:${c.color}"></i>${esc(c.name)}</button>`).join('')}</div></div>
    <div class="field"><span class="l">Prioridad</span><div class="chips" id="qa-pri">${['none', 'low', 'medium', 'high', 'urgent'].map((p) => `<button class="chip" data-v="${p}"><i class="cat-dot" style="background:${PRI_COLOR[p]}"></i>${PRI[p]}</button>`).join('')}</div></div>
    <p class="hint" style="margin:0">Truco: escribe la fecha y la hora en la frase («el jueves a las 17», «cada lunes», «#estudios», «urgente») y la app lo entiende sola.</p>`,
    foot: `<button class="more-toggle" id="qa-more">Más opciones</button><div class="grow"></div><button class="btn primary" id="qa-save">Guardar</button>`,
  });
  const el = s.el; const txt = $('#qa-text', el);
  const cur = () => ({ ...draft, ...Object.fromEntries(Object.entries(parsed).filter(([k, v]) => v !== undefined && k !== 'title' && !(k === 'categoryId' && typed && draft._catManual))) });
  const sync = () => {
    const c = cur();
    $$('#qa-type button', el).forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === c.type));
    $$('#qa-cat button', el).forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === c.categoryId));
    $$('#qa-pri button', el).forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === (c.priority || 'none')));
    const t = today();
    $('#qa-date', el).innerHTML = [[t, 'Hoy'], [addDays(t, 1), 'Mañana'], [addDays(t, 2), 'Pasado'], [D.startOfWeek(addDays(t, 7)), 'Próx. semana'], [null, 'Sin fecha']].map(([d, l]) => `<button class="chip" data-v="${d ?? ''}" aria-pressed="${(c.date ?? '') === (d ?? '')}">${l}</button>`).join('');
    $('#qa-d', el).value = c.date || ''; $('#qa-s', el).value = c.start || ''; $('#qa-e', el).value = c.end || '';
    $('#qa-e', el).hidden = c.type === 'reminder';
    const chips = [];
    if (parsed.date) chips.push(`<span class="pill blue">${D.relDay(parsed.date)}</span>`);
    if (parsed.start) chips.push(`<span class="pill blue">${parsed.start}${parsed.end ? '–' + parsed.end : ''}</span>`);
    if (parsed.repeat) chips.push(`<span class="pill muted">${FREQ[parsed.repeat.freq]}</span>`);
    if (parsed.categoryId) chips.push(`<span class="pill muted"><i class="cat-dot" style="background:${catColor(parsed.categoryId)}"></i>${esc(cat(parsed.categoryId)?.name)}</span>`);
    if (parsed.priority) chips.push(`<span class="pill ${parsed.priority}">${PRI[parsed.priority]}</span>`);
    if (parsed.type) chips.push(`<span class="pill muted">${TYPE[parsed.type]}</span>`);
    $('#qa-parsed', el).innerHTML = chips.join('');
  };
  const set = (k, v) => { draft[k] = v; if (k in parsed) delete parsed[k]; sync(); };
  txt.addEventListener('input', () => { typed = true; parsed = txt.value.trim() ? parseQuick(txt.value, store.categories) : {}; if (draft._catManual) delete parsed.categoryId; sync(); });
  $('#qa-type', el).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; set('type', b.dataset.v); if (b.dataset.v === 'event' && !cur().start) { draft.start = '10:00'; draft.end = '11:00'; sync(); } };
  $('#qa-cat', el).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; draft._catManual = true; set('categoryId', cur().categoryId === b.dataset.v ? null : b.dataset.v); };
  $('#qa-pri', el).onclick = (e) => { const b = e.target.closest('button'); if (b) set('priority', b.dataset.v); };
  $('#qa-date', el).onclick = (e) => { const b = e.target.closest('button'); if (b) set('date', b.dataset.v || null); };
  $('#qa-d', el).onchange = (e) => set('date', e.target.value || null);
  $('#qa-s', el).onchange = (e) => { const v = e.target.value || null; const c = cur(); const dur = c.start && c.end ? toMin(c.end) - toMin(c.start) : 60; draft.start = v; draft.end = v ? fromMin(toMin(v) + (dur > 0 ? dur : 60)) : null; delete parsed.start; delete parsed.end; if (v && !cur().date) draft.date = today(); sync(); };
  $('#qa-e', el).onchange = (e) => set('end', e.target.value || null);
  const build = () => {
    const c = cur(); const title = (parsed.title || txt.value).trim();
    const it = blankItem(c.type);
    Object.assign(it, { title, date: c.date || null, start: c.date ? c.start : null, end: c.date && c.type !== 'reminder' ? c.end : null, categoryId: c.categoryId, priority: c.priority || 'none' });
    if (parsed.repeat) it.repeat = parsed.repeat;
    if (parsed.duration && !it.start) it.duration = parsed.duration;
    if (it.type === 'reminder' && it.date && !it.start) it.start = '09:00';
    if (it.type === 'event' && it.date && !it.start) { it.start = null; it.end = null; }
    if (it.start && it.end && toMin(it.end) <= toMin(it.start)) it.end = fromMin(toMin(it.start) + 60);
    if (!it.start) it.alerts = [];
    return it;
  };
  const save = () => {
    const it = build();
    if (!it.title) { txt.focus(); txt.style.borderColor = 'var(--red)'; return; }
    store.saveItem(it); s.close();
    toast(`${TYPE[it.type]} añadida${it.date ? ' · ' + D.relDay(it.date).toLowerCase() + (it.start ? ' ' + it.start : '') : ''}`, () => { store.deleteItem(it.id); toast('Eliminada'); }, true);
  };
  $('#qa-save', el).onclick = save;
  txt.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
  $('#qa-more', el).onclick = () => { const it = build(); s.close(); setTimeout(() => openEditor(bareOcc(it), true), 230); };
  sync();
  setTimeout(() => txt.focus(), 60);
}

function blankItem(type) {
  const st = store.settings;
  return { id: uid(), type, title: '', notes: '', date: today(), endDate: null, start: null, end: null, due: null, duration: null, categoryId: null, priority: 'none', status: 'pending', alerts: [st.defaultAlert ?? 15], notify: true, repeat: { freq: 'none', interval: 1, days: [], until: null }, exceptions: {}, fixed: type === 'event' };
}

// ---------- EDITOR COMPLETO ----------
function openEditor(o, isNew = false) {
  const orig = snap(o.item);
  const it = snap(o.item);
  // en una repetición mostramos la fecha y la hora de esa aparición
  const f = { ...it, date: o.date, start: o.start, end: o.end, status: o.status, endDate: o.endDate !== o.date ? o.endDate : null };
  const allDay = !f.start;
  const body = `
    <input class="title-input" id="ed-title" value="${esc(f.title)}" placeholder="Nombre de la actividad" aria-label="Nombre">
    <div class="seg" id="ed-type">${Object.entries(TYPE).map(([k, l]) => `<button data-v="${k}" aria-pressed="${f.type === k}">${l}</button>`).join('')}</div>
    <div class="fields-2"><div class="field"><label for="ed-date">Fecha de inicio</label><input type="date" class="input" id="ed-date" value="${f.date || ''}"></div>
      <div class="field" id="f-enddate"><label for="ed-enddate">Fecha de fin</label><input type="date" class="input" id="ed-enddate" value="${f.endDate || ''}" min="${f.date || ''}"></div></div>
    <div class="set-row" style="padding:0;border:0"><div class="lbl"><b>Todo el día / sin hora</b></div><label class="switch"><input type="checkbox" id="ed-allday" ${allDay ? 'checked' : ''}><span></span></label></div>
    <div class="fields-2" id="f-times" ${allDay ? 'hidden' : ''}><div class="field"><label for="ed-start">Hora de inicio</label><input type="time" class="input" id="ed-start" value="${f.start || ''}" step="300"></div>
      <div class="field" id="f-end"><label for="ed-end">Hora de fin</label><input type="time" class="input" id="ed-end" value="${f.end || ''}" step="300"></div></div>
    <div class="fields-2" id="f-task"><div class="field"><label for="ed-due">Fecha límite</label><input type="date" class="input" id="ed-due" value="${f.due || ''}"></div>
      <div class="field"><label for="ed-dur">Duración estimada</label><select class="input" id="ed-dur"><option value="">Automática</option>${[15, 30, 45, 60, 90, 120, 180, 240].map((m) => `<option value="${m}" ${f.duration === m ? 'selected' : ''}>${D.fmtDur(m)}</option>`).join('')}</select></div></div>
    <div class="field"><span class="l">Categoría</span><div class="chips" id="ed-cat">${store.categories.map((c) => `<button class="chip" data-v="${c.id}" aria-pressed="${f.categoryId === c.id}"><i class="cat-dot" style="background:${c.color}"></i>${esc(c.name)}</button>`).join('')}</div></div>
    <div class="field"><span class="l">Prioridad</span><div class="chips" id="ed-pri">${['none', 'low', 'medium', 'high', 'urgent'].map((p) => `<button class="chip" data-v="${p}" aria-pressed="${(f.priority || 'none') === p}"><i class="cat-dot" style="background:${PRI_COLOR[p]}"></i>${PRI[p]}</button>`).join('')}</div></div>
    <div class="field"><span class="l">Estado</span><div class="seg" id="ed-status">${Object.entries(STATUS).map(([k, l]) => `<button data-v="${k}" aria-pressed="${f.status === k}">${l}</button>`).join('')}</div></div>
    <div class="field"><span class="l">Avisarme</span><div class="chips" id="ed-alerts">${ALERTS.map(([m, l]) => `<button class="chip" data-v="${m}" aria-pressed="${(f.alerts || []).includes(m)}">${m ? l + ' antes' : l}</button>`).join('')}</div>
      <label style="display:flex;gap:8px;align-items:center;font-size:13.5px;color:var(--ink-2)"><input type="checkbox" id="ed-notify" ${f.notify !== false ? 'checked' : ''}> Enviar notificaciones de esta actividad</label></div>
    <div class="field"><label for="ed-freq">Repetir</label><div class="fields-3"><select class="input" id="ed-freq">${Object.entries(FREQ).map(([k, l]) => `<option value="${k}" ${f.repeat?.freq === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
      <select class="input" id="ed-int" aria-label="Cada cuánto">${[1, 2, 3, 4].map((n) => `<option value="${n}" ${(f.repeat?.interval || 1) === n ? 'selected' : ''}>${n === 1 ? 'Siempre' : `Cada ${n}`}</option>`).join('')}</select>
      <input type="date" class="input" id="ed-until" value="${f.repeat?.until || ''}" aria-label="Hasta" title="Hasta (opcional)"></div>
      <div class="weekdays" id="ed-days" ${f.repeat?.freq === 'weekly' ? '' : 'hidden'}>${WD.map((d, i) => `<button data-v="${i + 1}" aria-pressed="${(f.repeat?.days?.length ? f.repeat.days : [f.date ? D.weekday(f.date) : 1]).includes(i + 1)}">${d}</button>`).join('')}</div></div>
    <div class="set-row" style="padding:0;border:0"><div class="lbl"><b>Cita fija</b><span>«Reorganizar mi día» nunca la moverá</span></div><label class="switch"><input type="checkbox" id="ed-fixed" ${f.fixed ? 'checked' : ''}><span></span></label></div>
    <div class="field"><label for="ed-notes">Descripción</label><textarea class="input" id="ed-notes" placeholder="Notas, enlaces, lo que necesites">${esc(f.notes || '')}</textarea></div>`;
  const s = sheet({
    title: isNew ? 'Nueva actividad' : o.recurring ? 'Actividad que se repite' : 'Editar actividad', body,
    foot: isNew ? `<div class="grow"></div><button class="btn primary" data-save>Guardar</button>` : `<button class="icon-btn" data-del title="Eliminar" aria-label="Eliminar">${I('trash')}</button><button class="icon-btn" data-dup title="Duplicar" aria-label="Duplicar">${I('copy')}</button>${o.item.type === 'task' ? `<button class="icon-btn" data-findslot title="Buscar hueco" aria-label="Buscar hueco">${I('clock')}</button>` : ''}<button class="btn sm ghost" data-postpone>Posponer</button><div class="grow"></div><button class="btn primary" data-save>Guardar</button>`,
    wide: true,
  });
  const el = s.el;
  const segSel = (id, multi) => { $(id, el).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (multi) b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true'); else { $$(id + ' button', el).forEach((x) => x.setAttribute('aria-pressed', x === b)); } vis(); }; };
  segSel('#ed-type'); segSel('#ed-cat'); segSel('#ed-pri'); segSel('#ed-status'); segSel('#ed-alerts', true); segSel('#ed-days', true);
  // categoría: permitir deseleccionar
  $('#ed-cat', el).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; const on = b.getAttribute('aria-pressed') === 'true'; $$('#ed-cat button', el).forEach((x) => x.setAttribute('aria-pressed', false)); b.setAttribute('aria-pressed', !on); };
  const val = (id) => $(id, el).value;
  const pressed = (id) => $$(id + ' button[aria-pressed="true"]', el).map((b) => b.dataset.v);
  const vis = () => {
    const type = pressed('#ed-type')[0];
    $('#f-task', el).hidden = type !== 'task';
    $('#f-end', el).hidden = type === 'reminder';
    $('#f-enddate', el).hidden = type === 'reminder';
    $('#ed-days', el).hidden = val('#ed-freq') !== 'weekly';
    $('#f-times', el).hidden = $('#ed-allday', el).checked;
  };
  $('#ed-allday', el).onchange = () => { if (!$('#ed-allday', el).checked && !val('#ed-start')) { $('#ed-start', el).value = '10:00'; $('#ed-end', el).value = '11:00'; } vis(); };
  $('#ed-freq', el).onchange = vis;
  $('#ed-date', el).onchange = () => { $('#ed-enddate', el).min = val('#ed-date'); };
  $('#ed-start', el).onchange = () => { const s0 = toMin(f.start || val('#ed-start')), e0 = toMin(f.end); const dur = s0 != null && e0 != null && e0 > s0 ? e0 - s0 : 60; if (val('#ed-start')) $('#ed-end', el).value = fromMin(toMin(val('#ed-start')) + dur); f.start = val('#ed-start'); f.end = val('#ed-end'); };
  vis();

  const collect = () => {
    const allday = $('#ed-allday', el).checked; const type = pressed('#ed-type')[0];
    const date = val('#ed-date') || null;
    const r = { freq: val('#ed-freq'), interval: Number(val('#ed-int')), until: val('#ed-until') || null, days: val('#ed-freq') === 'weekly' ? pressed('#ed-days').map(Number) : [] };
    let start = allday || !date ? null : val('#ed-start') || null, end = allday || !date || type === 'reminder' ? null : val('#ed-end') || null;
    if (type === 'reminder' && date && !start) start = '09:00';
    if (start && end && toMin(end) <= toMin(start)) end = fromMin(toMin(start) + 30);
    return {
      title: val('#ed-title').trim() || 'Sin título', type, date, start, end,
      endDate: type !== 'reminder' && val('#ed-enddate') && val('#ed-enddate') > date ? val('#ed-enddate') : null,
      due: type === 'task' ? val('#ed-due') || null : null, duration: type === 'task' && val('#ed-dur') ? Number(val('#ed-dur')) : null,
      categoryId: pressed('#ed-cat')[0] || null, priority: pressed('#ed-pri')[0] || 'none', status: pressed('#ed-status')[0] || 'pending',
      alerts: pressed('#ed-alerts').map(Number), notify: $('#ed-notify', el).checked, repeat: date ? r : { freq: 'none', interval: 1, days: [], until: null },
      fixed: $('#ed-fixed', el).checked, notes: val('#ed-notes'),
    };
  };

  $('[data-save]', el).onclick = async () => {
    const c = collect();
    if (isNew || !o.recurring) {
      const item = store.item(o.id) || { ...it };
      Object.assign(item, c); if (!D.isRecurring(item)) item.exceptions = {};
      store.saveItem(item); s.close(); toast(isNew ? 'Guardado' : 'Cambios guardados', isNew ? null : () => restore([orig]), !isNew);
      return;
    }
    // es una repetición: preguntar el alcance
    const scope = await choose('¿Qué quieres cambiar?', 'Esta actividad se repite. Puedes cambiar solo esta vez o toda la serie.', [{ label: 'Solo esta vez', value: 'one' }, { label: 'Toda la serie', value: 'all', cls: 'primary' }]);
    if (!scope) return;
    const item = store.item(o.id);
    if (scope === 'one') {
      // se separa en una actividad independiente
      item.exceptions = { ...(item.exceptions || {}), [o.orig]: { deleted: true } }; store.saveItem(item);
      const single = { ...snap(item), ...c, id: uid(), repeat: { freq: 'none', interval: 1, days: [], until: null }, exceptions: {} };
      store.saveItem(single);
    } else {
      const shiftDays = c.date && o.date ? D.diffDays(o.date, c.date) : 0;
      const next = { ...item, ...c, date: shiftDays ? addDays(item.date, shiftDays) : item.date, status: item.status };
      if (c.repeat.freq === 'none') next.exceptions = {};
      // la fecha de fin de varios días se recalcula sobre la serie
      if (c.endDate) next.endDate = addDays(next.date, D.diffDays(c.date, c.endDate));
      // la hora nueva se aplica también a las repeticiones con hora propia
      if (c.start !== o.start || c.end !== o.end) for (const k of Object.keys(next.exceptions || {})) { delete next.exceptions[k].start; delete next.exceptions[k].end; }
      if (c.status !== o.status) next.exceptions = { ...next.exceptions, [o.orig]: { ...(next.exceptions?.[o.orig] || {}), status: c.status } };
      store.saveItem(next);
    }
    s.close(); toast('Cambios guardados', () => restore([orig]), true);
  };
  if (isNew) return;
  $('[data-del]', el).onclick = async () => {
    let scope = 'all';
    if (o.recurring) { scope = await choose('Eliminar actividad', 'Esta actividad se repite.', [{ label: 'Solo esta vez', value: 'one' }, { label: 'Toda la serie', value: 'all', cls: 'danger' }]); if (!scope) return; }
    deleteOcc(o, scope); s.close();
  };
  $('[data-dup]', el).onclick = () => { duplicate(o); s.close(); };
  $('[data-postpone]', el).onclick = (e) => postponeMenu(o, e.currentTarget, s.close);
  $('[data-findslot]', el) && ($('[data-findslot]', el).onclick = () => { s.close(); setTimeout(() => slotFinder(o), 230); });
}

function deleteOcc(o, scope) {
  const it = store.item(o.id); const before = snap(it);
  if (o.recurring && scope === 'one') { it.exceptions = { ...(it.exceptions || {}), [o.orig]: { deleted: true } }; store.saveItem(it); }
  else store.deleteItem(o.id);
  toast('Eliminada', () => { before.deleted = false; restore([before]); });
}
function duplicate(o) {
  const c = { ...snap(o.item), id: uid(), title: o.item.title + ' (copia)', date: o.date, start: o.start, end: o.end, status: 'pending', exceptions: {}, example: false, repeat: { freq: 'none', interval: 1, days: [], until: null } };
  delete c.snooze;
  store.saveItem(c); toast('Duplicada', () => { store.deleteItem(c.id); });
  openEditor(bareOcc(c));
}
function deleteCategory(id) {
  const c = cat(id); const n = store.items.filter((i) => i.categoryId === id).length;
  const others = store.categories.filter((x) => x.id !== id);
  const otros = others.find((x) => x.name === 'Otros') || others[0];
  choose('Eliminar categoría', `Vas a eliminar «${esc(c.name)}».${n ? ` Sus ${n} actividades pasarán a «${esc(otros?.name || 'sin categoría')}».` : ''}`, [{ label: 'Cancelar', value: null }, { label: 'Eliminar', value: 'y', cls: 'danger' }]).then((v) => { if (v) { store.deleteCategory(id, otros?.id); toast('Categoría eliminada'); } });
}

// ---------- menús ----------
function menu(anchor, items) {
  closeMenu();
  const m = document.createElement('div'); m.className = 'menu'; m.id = 'menu';
  m.innerHTML = items.map((x, i) => x === '-' ? '<hr>' : `<button data-i="${i}" class="${x.cls || ''}">${x.icon ? I(x.icon) : ''}${x.label}</button>`).join('');
  document.body.append(m);
  const r = anchor.getBoundingClientRect(); const mw = m.offsetWidth, mh = m.offsetHeight;
  m.style.left = Math.max(8, Math.min(innerWidth - mw - 8, r.right - mw)) + 'px';
  m.style.top = (r.bottom + mh + 8 > innerHeight ? Math.max(8, r.top - mh - 6) : r.bottom + 6) + 'px';
  m.onclick = (e) => { const b = e.target.closest('[data-i]'); if (!b) return; closeMenu(); items[Number(b.dataset.i)].run(); };
  setTimeout(() => document.addEventListener('click', closeMenu, { once: true }), 0);
}
function closeMenu() { $('#menu')?.remove(); }

function moveTo(o, date, label) {
  const before = changeOcc(o, { date }, 'one');
  toast(`${label}`, () => restore([before]));
}
function occMenu(o, anchor) {
  if (!o) return;
  const t = today();
  menu(anchor, [
    { label: 'Editar', icon: 'edit', run: () => openEditor(o) },
    ...(o.item.type === 'task' && o.status !== 'done' ? [{ label: 'Buscar hueco libre', icon: 'clock', run: () => slotFinder(o) }] : []),
    ...(o.status !== 'done' ? [{ label: 'Pasar a mañana', icon: 'arrow', run: () => moveTo(o, addDays(o.date && o.date > t ? o.date : t, 1), 'Movida a mañana') },
      { label: 'Pasar a la semana que viene', icon: 'arrow', run: () => moveTo(o, addDays(o.date || t, 7), 'Movida una semana') }] : []),
    { label: o.status === 'progress' ? 'Marcar como pendiente' : 'Marcar en curso', icon: 'clock', run: () => { const b = changeOcc(o, { status: o.status === 'progress' ? 'pending' : 'progress' }, 'one'); toast('Estado cambiado', () => restore([b])); } },
    { label: 'Duplicar', icon: 'copy', run: () => duplicate(o) },
    '-',
    { label: 'Eliminar', icon: 'trash', cls: 'danger', run: async () => { let sc = 'all'; if (o.recurring) { sc = await choose('Eliminar', 'Esta actividad se repite.', [{ label: 'Solo esta vez', value: 'one' }, { label: 'Toda la serie', value: 'all', cls: 'danger' }]); if (!sc) return; } deleteOcc(o, sc); } },
  ]);
}
function snooze(o, at) {
  const it = store.item(o.id); const before = snap(it);
  it.snooze = { ...(it.snooze || {}), [o.orig]: at.toISOString() };
  if (o.status === 'done') changeOcc(o, { status: 'pending' });
  store.saveItem(it);
  toast(`Pospuesto hasta ${at.toDateString() === new Date().toDateString() ? 'las ' + at.toTimeString().slice(0, 5) : D.relDay(D.toISODate(at)).toLowerCase() + ' a las ' + at.toTimeString().slice(0, 5)}`, () => restore([before]));
}
function snoozeMenu(o, anchor) {
  const tomorrow9 = D.dateTime(addDays(today(), 1), '09:00');
  menu(anchor, [
    { label: '10 minutos', icon: 'snooze', run: () => snooze(o, new Date(Date.now() + 10 * 60000)) },
    { label: '1 hora', icon: 'snooze', run: () => snooze(o, new Date(Date.now() + 60 * 60000)) },
    { label: 'Esta tarde (18:00)', icon: 'snooze', run: () => snooze(o, D.dateTime(today(), '18:00')) },
    { label: 'Mañana a las 9:00', icon: 'snooze', run: () => snooze(o, tomorrow9) },
  ].filter((x) => !x.label.includes('18:00') || new Date().getHours() < 17));
}
function postponeMenu(o, anchor, after) {
  const t = today();
  const items = [];
  if (o.item.type === 'reminder') items.push(
    { label: '10 minutos', icon: 'snooze', run: () => { snooze(o, new Date(Date.now() + 600000)); after(); } },
    { label: '1 hora', icon: 'snooze', run: () => { snooze(o, new Date(Date.now() + 3600000)); after(); } });
  items.push(
    { label: 'Mañana', icon: 'arrow', run: () => { moveTo(o, addDays(o.date && o.date > t ? o.date : t, 1), 'Movida a mañana'); after(); } },
    { label: 'Dentro de 2 días', icon: 'arrow', run: () => { moveTo(o, addDays(o.date || t, 2), 'Movida 2 días'); after(); } },
    { label: 'La semana que viene', icon: 'arrow', run: () => { moveTo(o, addDays(o.date || t, 7), 'Movida una semana'); after(); } });
  if (o.item.type === 'task') items.push({ label: 'Buscar hueco libre…', icon: 'clock', run: () => { after(); setTimeout(() => slotFinder(o), 230); } });
  menu(anchor, items);
}

// ---------- BUSCAR HUECO ----------
function slotFinder(o) {
  if (!o) return;
  const habits = learnHabits(store.items);
  let dur = estimatedDuration(o.item, habits);
  const s = sheet({ title: 'Buscar hueco', body: `<div><div style="font-weight:600">${esc(o.item.title)}</div><div class="hint">${esc(whenText(o))}${o.item.due ? ' · límite ' + D.relDay(o.item.due).toLowerCase() : ''}</div></div>
    <div class="field"><label for="sf-dur">¿Cuánto tiempo necesitas?</label><select class="input" id="sf-dur">${[15, 30, 45, 60, 90, 120, 180, 240].map((m) => `<option value="${m}" ${m === dur ? 'selected' : ''}>${D.fmtDur(m)}</option>`).join('')}</select></div>
    <div class="field"><span class="l">Huecos libres que encajan</span><div class="agenda" id="sf-list"></div></div>` });
  const draw = () => {
    const tmp = { ...o, item: { ...o.item, duration: dur } };
    const res = suggestSlots(store.items, tmp, store.settings);
    $('#sf-list', s.el).innerHTML = res.slots.length ? res.slots.map((sl, i) => `<button class="row" data-i="${i}" style="text-align:left;width:100%"><span class="bar" style="background:var(--green)"></span><div class="body"><div class="title">${D.relDay(sl.date)} · ${sl.start}–${sl.end}</div><div class="meta">${D.fmtLong(sl.date)}${o.item.due && sl.date > o.item.due ? ' · después de la fecha límite' : ''}</div></div>${I('arrow')}</button>`).join('') : '<div class="empty">No hay huecos de esa duración en las próximas dos semanas. Prueba con menos tiempo o revisa tu jornada en Ajustes.</div>';
    $$('#sf-list [data-i]', s.el).forEach((b) => (b.onclick = () => {
      const sl = res.slots[Number(b.dataset.i)];
      let before;
      if (!o.date && !o.recurring) { const it = store.item(o.id); before = snap(it); Object.assign(it, { date: sl.date, start: sl.start, end: sl.end }); store.saveItem(it); }
      else before = changeOcc(o, { date: sl.date, start: sl.start, end: sl.end }, 'one');
      s.close(); toast(`Planificada ${D.relDay(sl.date).toLowerCase()} a las ${sl.start}`, () => restore([before]), true);
    }));
  };
  $('#sf-dur', s.el).onchange = (e) => { dur = Number(e.target.value); draw(); };
  draw();
}

// ---------- REORGANIZAR MI DÍA ----------
function reorgSheet(date) {
  let res = reorganizeDay(store.items, date, store.settings);
  const t = today();
  const s = sheet({ title: 'Reorganizar mi día', wide: true, body: '<div id="rg"></div>', foot: `<button class="btn ghost" data-close2>Cancelar</button><div class="grow"></div><button class="btn primary" id="rg-apply">Aplicar cambios</button>` });
  const el = s.el;
  const draw = () => {
    const ps = res.proposals;
    const acc = ps.filter((p) => p.accept && p.to).length;
    $('#rg', el).innerHTML = `
      <div class="seg" style="margin-bottom:12px">${[[t, 'Hoy'], [addDays(t, 1), 'Mañana']].map(([d, l]) => `<button data-day="${d}" aria-pressed="${date === d}">${l}</button>`).join('')}</div>
      <div class="summary-bar">${I('clock')}<span>${D.relDay(date)} tienes <b>${String(res.totalHours).replace('.', ',')} h</b> ocupadas de un máximo de ${res.capacityHours} h.${res.overloaded ? ' <b style="color:var(--red)">Vas sobrecargado</b>: propongo pasar parte a los próximos días.' : ''}</span></div>
      <p class="hint" style="margin:12px 0 10px">No cambio nada hasta que pulses «Aplicar». Las citas fijas y los eventos no se mueven. Marca o desmarca cada propuesta y ajusta la hora si quieres.</p>
      <div style="display:flex;flex-direction:column;gap:8px">${ps.length ? ps.map((p, i) => `
        <div class="prop ${p.to ? (p.accept ? 'on' : 'off') : 'off'}">
          <button class="check ${p.accept && p.to ? 'on' : ''}" data-acc="${i}" ${p.to ? '' : 'disabled'} aria-label="Aceptar propuesta">${I('check')}</button>
          <div><div class="title">${esc(p.occ.item.title)} ${priPill(p.occ)}</div>
            <div class="move"><s>${p.from.date ? D.relDay(p.from.date) + (p.from.start ? ' ' + p.from.start : ' · sin hora') : 'Sin fecha'}</s>${I('arrow')}<b>${p.to ? `${D.relDay(p.to.date)} ${p.to.start}–${p.to.end}` : 'Sin hueco'}</b><span class="hint">${D.fmtDur(p.duration)}</span></div>
            <div class="why">${esc(p.reason)}</div>
            ${p.to ? `<div class="edit"><input type="date" class="input" data-ed="${i}" data-k="date" value="${p.to.date}" aria-label="Fecha"><input type="time" class="input" data-ed="${i}" data-k="start" value="${p.to.start}" step="300" aria-label="Hora"></div>` : ''}
          </div></div>`).join('') : `<div class="empty">${D.relDay(date)} está en orden: no hay tareas atrasadas ni sin hora que recolocar.</div>`}</div>`;
    $('#rg-apply', el).textContent = acc ? `Aplicar ${acc} ${acc === 1 ? 'cambio' : 'cambios'}` : 'Aplicar cambios';
    $('#rg-apply', el).disabled = !acc;
  };
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-acc]'); if (b) { const p = res.proposals[Number(b.dataset.acc)]; p.accept = !p.accept; draw(); }
    const d = e.target.closest('[data-day]'); if (d) { date = d.dataset.day; res = reorganizeDay(store.items, date, store.settings); draw(); }
    if (e.target.closest('[data-close2]')) s.close();
  });
  el.addEventListener('change', (e) => {
    const i = e.target.dataset.ed; if (i === undefined) return;
    const p = res.proposals[Number(i)];
    if (e.target.dataset.k === 'date') p.to.date = e.target.value;
    else { p.to.start = e.target.value; p.to.end = fromMin(toMin(e.target.value) + p.duration); }
    p.accept = true; draw();
  });
  $('#rg-apply', el).onclick = () => {
    const snaps = [];
    for (const p of res.proposals) {
      if (!p.accept || !p.to) continue;
      const it = store.item(p.occ.id);
      if (!snaps.find((x) => x.id === it.id)) snaps.push(snap(it));
      if (!p.occ.date && !p.occ.recurring) { Object.assign(it, p.to); store.saveItem(it); }
      else changeOcc(p.occ, { ...p.to }, 'one');
    }
    s.close(); toast(`Día reorganizado: ${snaps.length} ${snaps.length === 1 ? 'cambio' : 'cambios'}`, () => restore(snaps), true);
  };
  draw();
}

// ---------- ARRASTRAR Y SOLTAR ----------
let drag = null, justDragged = false;
function bindDrag(v) {
  v.onpointerdown = (e) => {
    if (e.button > 0) return;
    const rs = e.target.closest('[data-resize]');
    const src = e.target.closest('[data-drag]');
    if (!src) return;
    const o = findOcc(src.dataset.drag); if (!o) return;
    if (rs) { startResize(e, src, o); return; }
    if (e.pointerType === 'mouse') e.preventDefault();
    const r = src.getBoundingClientRect();
    drag = { o, src, x0: e.clientX, y0: e.clientY, dy: e.clientY - r.top, w: r.width, h: r.height, active: false, touch: e.pointerType !== 'mouse', id: e.pointerId };
    if (drag.touch) drag.timer = setTimeout(() => activate(e), 320);
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onCancel);
  };
}
function activate(e) {
  if (!drag) return;
  drag.active = true; navigator.vibrate?.(12);
  const g = drag.src.cloneNode(true); g.classList.add('drag-ghost'); document.body.classList.add('no-select'); g.style.width = drag.w + 'px'; g.style.height = drag.h + 'px'; g.style.left = drag.src.getBoundingClientRect().left + 'px'; g.style.top = drag.src.getBoundingClientRect().top + 'px'; g.style.right = 'auto';
  document.body.append(g); drag.ghost = g; drag.src.classList.add('dragging');
  document.addEventListener('touchmove', preventTouch, { passive: false });
}
const preventTouch = (e) => { if (drag?.active) e.preventDefault(); };
function onMove(e) {
  if (!drag) return;
  const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
  if (!drag.active) {
    if (drag.touch) { if (Math.hypot(dx, dy) > 8) cleanupDrag(); return; }
    if (Math.hypot(dx, dy) < 5) return;
    activate(e);
  }
  e.preventDefault();
  drag.ghost.style.left = (e.clientX - drag.w / 2) + 'px'; drag.ghost.style.top = (e.clientY - drag.dy) + 'px';
  drag.ghost.style.visibility = 'hidden';
  const under = document.elementFromPoint(e.clientX, e.clientY);
  drag.ghost.style.visibility = '';
  $$('.drop-on').forEach((x) => x.classList.remove('drop-on')); $('#drophint')?.remove();
  drag.target = null;
  const col = under?.closest('[data-col-date]');
  if (col) {
    const r = col.getBoundingClientRect();
    const dur = D.occDuration(drag.o, 60);
    let m = Math.round(((e.clientY - drag.dy - r.top) / 56) * 60 / 15) * 15; m = Math.max(0, Math.min(24 * 60 - dur, m));
    drag.target = { date: col.dataset.colDate, start: fromMin(m), end: fromMin(m + dur) };
    const hint = document.createElement('div'); hint.className = 'drop-hint'; hint.id = 'drophint';
    hint.style.top = (m / 60 * 56) + 'px'; hint.style.height = (dur / 60 * 56 - 2) + 'px'; hint.textContent = `${drag.target.start}–${drag.target.end}`;
    col.append(hint);
  } else {
    const ad = under?.closest('[data-allday-date]'); const mc = under?.closest('[data-month-date]');
    if (ad) { ad.classList.add('drop-on'); drag.target = { date: ad.dataset.alldayDate, start: null, end: null }; }
    else if (mc) { mc.classList.add('drop-on'); drag.target = { date: mc.dataset.monthDate }; }
  }
  // desplazamiento automático en los bordes
  const wrap = $('#gridwrap');
  if (wrap) { const wr = wrap.getBoundingClientRect(); if (e.clientY < wr.top + 90) wrap.scrollTop -= 12; else if (e.clientY > wr.bottom - 40) wrap.scrollTop += 12; }
}
function onUp() {
  if (!drag) return;
  const { active, target, o } = drag;
  cleanupDrag();
  if (!active) return;
  justDragged = true; setTimeout(() => (justDragged = false), 50);
  if (!target) return;
  if (target.date === o.date && target.start === o.start && !('start' in target && target.start === null && o.start)) return;
  const patch = { ...target };
  if (patch.start === null && o.item.type === 'reminder') delete patch.start, delete patch.end;
  ui._keepScroll = $('#gridwrap')?.scrollTop ?? null;
  const before = changeOcc(o, patch, 'one');
  toast(`${o.recurring ? 'Movida solo esta vez' : 'Movida'} · ${D.relDay(target.date).toLowerCase()}${target.start ? ' ' + target.start : ''}`, () => restore([before]));
}
function onCancel() { cleanupDrag(); }
function cleanupDrag() {
  if (!drag) return;
  clearTimeout(drag.timer); drag.ghost?.remove(); document.body.classList.remove('no-select'); drag.src?.classList.remove('dragging');
  $$('.drop-on').forEach((x) => x.classList.remove('drop-on')); $('#drophint')?.remove();
  document.removeEventListener('pointermove', onMove); document.removeEventListener('pointerup', onUp); document.removeEventListener('pointercancel', onCancel);
  document.removeEventListener('touchmove', preventTouch);
  drag = null;
}
function startResize(e, src, o) {
  e.preventDefault(); e.stopPropagation();
  const y0 = e.clientY, h0 = src.offsetHeight, s = toMin(o.start);
  let end = null;
  const mv = (ev) => {
    const h = Math.max(14, h0 + ev.clientY - y0);
    const dur = Math.max(15, Math.round((h / 56) * 60 / 15) * 15);
    end = Math.min(24 * 60 - 1, s + dur);
    src.style.height = ((end - s) / 60 * 56 - 2) + 'px';
    src.querySelector('.h').textContent = `${o.start}–${fromMin(end)}`;
  };
  const up = () => {
    document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up);
    justDragged = true; setTimeout(() => (justDragged = false), 50);
    if (end == null) return;
    ui._keepScroll = $('#gridwrap')?.scrollTop ?? null;
    const before = changeOcc(o, { end: fromMin(end) }, 'one');
    toast(`Duración: ${D.fmtDur(end - s)}`, () => restore([before]));
  };
  document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
}


// ---------- ASISTENTE (chat) ----------
const chat = { messages: [], busy: false };
try { const c = JSON.parse(sessionStorage.getItem('pm:chat') || '[]'); if (Array.isArray(c)) chat.messages = c; } catch { }
const saveChat = () => { try { sessionStorage.setItem('pm:chat', JSON.stringify(chat.messages.slice(-30))); } catch { } };

function agendaContext() {
  const t = today();
  const occ = D.expand(store.items, addDays(t, -7), addDays(t, 45)).slice(0, 250);
  const row = (o) => ({ key: o.key, type: o.item.type, title: o.item.title, date: o.date, start: o.start, end: o.end, category: cat(o.item.categoryId)?.name || null, priority: o.item.priority, status: o.status, fixed: !!o.item.fixed, repeats: o.recurring ? o.item.repeat.freq : 'none', due: o.item.due || null });
  const now = new Date();
  return {
    today: t, weekday: D.DAY_NAMES[now.getDay()], now: now.toTimeString().slice(0, 5), timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    name: store.settings.name || null, categories: store.categories.map((c) => c.name),
    workday: `${D.pad(store.settings.dayStart)}:00-${D.pad(store.settings.dayEnd)}:00`, breaks: store.settings.breaks, maxHoursPerDay: store.settings.maxLoadHours,
    activities: occ.map(row),
    undated_tasks: store.items.filter((i) => i.type === 'task' && !i.date && i.status !== 'done').slice(0, 50).map((i) => row(bareOcc(i))),
  };
}

function actionLabel(a) {
  const verb = { create: 'Crear', update: 'Cambiar', delete: 'Eliminar' }[a.op];
  return `${verb}: ${a.summary || a.title || ''}`;
}
function applyAction(a) {
  const catId = a.category ? store.categories.find((c) => c.name.toLowerCase() === a.category.toLowerCase())?.id || null : null;
  const repeat = a.repeat_freq && a.repeat_freq !== 'none' ? { freq: a.repeat_freq, interval: 1, days: a.repeat_days || [], until: null } : null;
  if (a.op === 'create') {
    const it = blankItem(a.type || 'task');
    Object.assign(it, { title: a.title || 'Sin título', date: a.date || null, start: a.date ? a.start || null : null, end: a.date && a.type !== 'reminder' ? a.end || null : null, categoryId: catId, priority: a.priority || 'none', due: a.due || null, notes: a.notes || '' });
    if (it.type === 'reminder' && it.date && !it.start) it.start = '09:00';
    if (it.start && !it.end && it.type !== 'reminder') it.end = fromMin(toMin(it.start) + 60);
    if (!it.start) it.alerts = [];
    if (repeat) it.repeat = repeat;
    store.saveItem(it); return { undo: () => store.deleteItem(it.id) };
  }
  const o = a.key ? findOcc(a.key) : null;
  if (!o) throw new Error('No encuentro esa actividad');
  const before = snap(o.item);
  if (a.op === 'delete') { if (o.recurring) { const it = store.item(o.id); it.exceptions = { ...(it.exceptions || {}), [o.orig]: { deleted: true } }; store.saveItem(it); } else store.deleteItem(o.id); return { undo: () => { before.deleted = false; store.saveItem(before); } }; }
  const timePatch = {};
  for (const k of ['date', 'start', 'end']) if (a[k] !== null && a[k] !== undefined) timePatch[k] = a[k];
  if (Object.keys(timePatch).length) changeOcc(o, timePatch, 'one');
  const it = store.item(o.id); let changed = false;
  if (a.title) { it.title = a.title; changed = true; }
  if (a.priority) { it.priority = a.priority; changed = true; }
  if (catId) { it.categoryId = catId; changed = true; }
  if (a.due) { it.due = a.due; changed = true; }
  if (a.notes) { it.notes = a.notes; changed = true; }
  if (a.type) { it.type = a.type; changed = true; }
  if (changed) store.saveItem(it);
  return { undo: () => store.saveItem(before) };
}

function openAssistant() {
  const ready = store.mode === 'cloud' && CONFIG.assistant !== false;
  const s = sheet({ title: 'Asistente', wide: true, body: `<div class="chat" id="chat"></div>`, foot: ready ? `<form id="chat-form" class="chat-form"><input class="input" id="chat-in" placeholder="Ej.: Organízame la semana: gimnasio L, X y V y estudiar 2 h cada tarde" autocomplete="off" aria-label="Escribe al asistente"><button class="btn primary" type="submit" aria-label="Enviar">${I('arrow')}</button></form>` : '' });
  const box = $('#chat', s.el);
  const draw = () => {
    if (!ready) { box.innerHTML = `<div class="empty">El asistente funciona cuando entras con tu cuenta. ${hasBackend() ? 'Inicia sesión desde Ajustes.' : 'Se activará en cuanto la app esté conectada a su servidor.'}</div>`; return; }
    box.innerHTML = (chat.messages.length ? '' : `<div class="chat-hello"><b>¿Qué quieres planificar?</b><span>Puedo crear actividades, mover cosas, organizarte la semana o decirte qué tienes pendiente. Siempre te enseño los cambios antes de guardarlos.</span><div class="chips">${['¿Qué tengo mañana?', 'Organízame la semana que viene', 'Ponme gimnasio lunes, miércoles y viernes a las 18:30', '¿Qué tareas tengo atrasadas?'].map((q) => `<button class="chip" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div></div>`) +
      chat.messages.map((m, mi) => `<div class="bubble ${m.role}">${esc(m.content).replace(/\n/g, '<br>')}${(m.actions || []).length ? `<div class="acts">${m.actions.map((a, ai) => `<div class="act ${a.state || ''}"><span>${esc(actionLabel(a))}</span>${a.state === 'done' ? '<span class="pill green">Hecho</span>' : a.state === 'no' ? '<span class="pill muted">Descartado</span>' : a.state === 'err' ? '<span class="pill urgent">No se pudo</span>' : `<button class="btn sm" data-no="${mi}:${ai}">Descartar</button><button class="btn sm primary" data-yes="${mi}:${ai}">Aceptar</button>`}</div>`).join('')}${m.actions.filter((a) => !a.state).length > 1 ? `<button class="btn sm primary" data-all="${mi}">Aceptar todo</button>` : ''}</div>` : ''}</div>`).join('') +
      (chat.busy ? '<div class="bubble assistant typing"><i></i><i></i><i></i></div>' : '');
    box.scrollTop = box.scrollHeight;
  };
  const accept = (mi, ai) => { const a = chat.messages[mi].actions[ai]; try { applyAction(a); a.state = 'done'; } catch (e) { a.state = 'err'; toast(e.message); } };
  box.onclick = (e) => {
    const q = e.target.closest('[data-q]'); if (q) { send(q.dataset.q); return; }
    const y = e.target.closest('[data-yes]'); if (y) { const [mi, ai] = y.dataset.yes.split(':').map(Number); accept(mi, ai); toast('Guardado en tu agenda', null, true); }
    const n = e.target.closest('[data-no]'); if (n) { const [mi, ai] = n.dataset.no.split(':').map(Number); chat.messages[mi].actions[ai].state = 'no'; }
    const al = e.target.closest('[data-all]'); if (al) { const mi = Number(al.dataset.all); chat.messages[mi].actions.forEach((a, ai) => { if (!a.state) accept(mi, ai); }); toast('Cambios guardados en tu agenda', null, true); }
    saveChat(); draw();
  };
  async function send(text) {
    text = text.trim(); if (!text || chat.busy) return;
    chat.messages.push({ role: 'user', content: text }); chat.busy = true; draw();
    try {
      const { data: sess } = await store.sb.auth.getSession();
      const res = await fetch(`${CONFIG.supabaseUrl}/functions/v1/assistant`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${sess.session.access_token}`, apikey: CONFIG.supabaseAnonKey },
        body: JSON.stringify({ messages: chat.messages.map((m) => ({ role: m.role, content: m.content + ((m.actions || []).length ? '\n[Propuestas: ' + m.actions.map((a) => actionLabel(a) + (a.state === 'done' ? ' (aceptada)' : a.state === 'no' ? ' (descartada)' : '')).join('; ') + ']' : '') })), context: agendaContext() }),
      });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'El asistente no responde ahora mismo.');
      chat.messages.push({ role: 'assistant', content: out.reply || '', actions: out.actions || [] });
    } catch (e) {
      chat.messages.push({ role: 'assistant', content: navigator.onLine ? e.message : 'Sin conexión: el asistente necesita internet.', actions: [] });
    } finally { chat.busy = false; saveChat(); draw(); }
  }
  const f = $('#chat-form', s.el);
  if (f) { f.onsubmit = (e) => { e.preventDefault(); const i = $('#chat-in', s.el); const v = i.value; i.value = ''; send(v); }; setTimeout(() => $('#chat-in', s.el).focus(), 80); }
  draw();
}

// ---------- avisos en pantalla ----------
function toast(msg, undo, ok) {
  const box = $('#toasts'); if (!box) return;
  const t = document.createElement('div'); t.className = 'toast';
  t.innerHTML = `${ok ? `<span class="ok">${I('check')}</span>` : ''}<span>${esc(msg)}</span>${undo ? '<button>Deshacer</button>' : ''}`;
  box.append(t);
  const kill = () => { t.classList.add('out'); setTimeout(() => t.remove(), 260); };
  if (undo) t.querySelector('button').onclick = () => { kill(); undo(); };
  setTimeout(kill, undo ? 5500 : 3000);
  while (box.children.length > 3) box.firstChild.remove();
}

// ---------- copia de seguridad ----------
function exportData() {
  const blob = new Blob([JSON.stringify({ app: 'planing-me', version: 1, exportedAt: new Date().toISOString(), ...store.data }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `planing-me-${today()}.json`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function importData(file) {
  file.text().then((txt) => {
    const d = JSON.parse(txt);
    if (!Array.isArray(d.items) || !Array.isArray(d.categories)) throw new Error();
    choose('Importar copia', `La copia tiene ${d.items.filter((i) => !i.deleted).length} actividades. Se añadirán a las que ya tienes (las que coincidan se actualizarán).`, [{ label: 'Cancelar', value: null }, { label: 'Importar', value: 'y', cls: 'primary' }]).then((v) => {
      if (!v) return;
      d.categories.forEach((c) => store.saveCategory(c)); d.items.forEach((i) => store.saveItem(i));
      if (d.settings) store.updateSettings(d.settings);
      toast('Copia importada');
    });
  }).catch(() => toast('Ese archivo no es una copia válida de Planing Me'));
}

// ---------- acciones desde notificaciones ----------
function handleUrlParams() {
  const p = new URLSearchParams(location.search);
  const open = p.get('open'), action = p.get('action');
  if (open) handleAction({ type: action || 'open', key: open });
  if (open || action) history.replaceState(null, '', location.pathname + location.hash);
}
function handleAction(msg) {
  if (!msg || !msg.key) return;
  const o = findOcc(msg.key); if (!o) return;
  if (msg.type === 'done') { changeOcc(o, { status: 'done' }, 'one'); toast('Marcada como hecha', null, true); }
  else if (msg.type === 'snooze') snooze(o, new Date(Date.now() + 10 * 60000));
  else openEditor(o);
}

// ---------- acceso ----------
function renderAuth(mode = 'login') {
  shellReady = false;
  applyTheme();
  root.innerHTML = `<div class="auth"><form class="auth-card" id="auth" novalidate>
    <div class="brand"><span class="brand-mark">${I('logo')}</span>Planing Me</div>
    <h1>${mode === 'login' ? 'Hola de nuevo' : mode === 'signup' ? 'Crea tu cuenta' : 'Recuperar contraseña'}</h1>
    <p>${mode === 'login' ? 'Entra para ver tu agenda en cualquier dispositivo.' : mode === 'signup' ? 'Tus días, semanas y meses, sincronizados en el móvil y el ordenador.' : 'Te enviaremos un enlace para crear una nueva contraseña.'}</p>
    ${mode === 'signup' ? '<div class="field"><label for="au-name">Nombre</label><input class="input" id="au-name" autocomplete="given-name" placeholder="Pepe"></div>' : ''}
    <div class="field"><label for="au-email">Correo electrónico</label><input class="input" id="au-email" type="email" autocomplete="email" required></div>
    ${mode !== 'reset' ? `<div class="field"><label for="au-pass">Contraseña</label><input class="input" id="au-pass" type="password" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" minlength="6" required></div>` : ''}
    <div class="err" id="au-err" hidden></div><div class="ok-msg" id="au-ok" hidden></div>
    <button class="btn primary" style="height:46px" type="submit">${mode === 'login' ? 'Entrar' : mode === 'signup' ? 'Crear cuenta' : 'Enviar enlace'}</button>
    <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:14px">
      ${mode === 'login' ? '<button type="button" class="link" data-m="signup" style="color:var(--accent);font-weight:600">Crear una cuenta</button><button type="button" data-m="reset" style="color:var(--muted)">He olvidado la contraseña</button>' : '<button type="button" data-m="login" style="color:var(--accent);font-weight:600">Ya tengo cuenta</button>'}
    </div>
  </form></div>`;
  const f = $('#auth');
  f.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => renderAuth(b.dataset.m)));
  f.onsubmit = async (e) => {
    e.preventDefault();
    const err = $('#au-err'), ok = $('#au-ok'); err.hidden = ok.hidden = true;
    const email = $('#au-email').value.trim(), pass = $('#au-pass')?.value;
    const btn = f.querySelector('[type="submit"]'); btn.disabled = true;
    try {
      if (mode === 'login') { const r = await store.signIn(email, pass); await startApp(r.user); }
      else if (mode === 'signup') {
        const r = await store.signUp(email, pass, $('#au-name').value.trim());
        if (r.session) await startApp(r.user);
        else { ok.textContent = 'Te hemos enviado un correo para confirmar la cuenta. Ábrelo y vuelve aquí para entrar.'; ok.hidden = false; }
      } else { await store.resetPassword(email); ok.textContent = 'Revisa tu correo: tienes un enlace para crear una contraseña nueva.'; ok.hidden = false; }
    } catch (x) {
      const m = String(x.message || x);
      err.textContent = /Invalid login/i.test(m) ? 'Correo o contraseña incorrectos.' : /confirm/i.test(m) ? 'Tienes que confirmar tu correo antes de entrar. Revisa tu bandeja de entrada.' : /already registered/i.test(m) ? 'Ya existe una cuenta con ese correo. Inicia sesión.' : /Password should/i.test(m) ? 'La contraseña debe tener al menos 6 caracteres.' : /fetch|network/i.test(m) ? 'No hay conexión con el servidor. Comprueba tu internet.' : m;
      err.hidden = false;
    } finally { btn.disabled = false; }
  };
}
function showNewPassword() {
  const s = sheet({ title: 'Nueva contraseña', body: '<div class="field"><label for="np">Escribe tu nueva contraseña</label><input class="input" id="np" type="password" minlength="6" autocomplete="new-password"></div>', foot: '<div class="grow"></div><button class="btn primary" id="np-save">Guardar</button>' });
  $('#np-save', s.el).onclick = async () => { const r = await store.sb.auth.updateUser({ password: $('#np', s.el).value }); if (r.error) toast(r.error.message); else { s.close(); toast('Contraseña actualizada'); } };
}

boot();
