// Notificaciones: calcula qué avisos tocan y los programa (push real vía servidor + aviso local con la app abierta)
import { expand, today, addDays, dateTime, toMin } from './dates.js';
import { store } from './store.js';
import { CONFIG } from './config.js';

const HORIZON_DAYS = 45;
let timers = [];

export function notifSupport() {
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  return {
    ios, standalone,
    notification: 'Notification' in window,
    sw: 'serviceWorker' in navigator && window.isSecureContext,
    push: 'PushManager' in window,
    permission: 'Notification' in window ? Notification.permission : 'unsupported',
  };
}

const offsetLabel = (m) => m === 0 ? 'Ahora' : m < 60 ? `En ${m} min` : m < 1440 ? `En ${m / 60} h` : 'Mañana';

// Lista de avisos futuros según la configuración de cada elemento y los ajustes generales
export function buildSchedule(items, settings) {
  const n = settings.notif || {};
  const from = addDays(today(), -1), to = addDays(today(), HORIZON_DAYS);
  const now = Date.now();
  const out = [];
  for (const o of expand(items, from, to)) {
    const it = o.item;
    if (it.notify === false || o.status === 'done') continue;
    if (o.recurring && n.recurring === false) continue;
    const kindOk = it.type === 'reminder' ? n.reminders !== false : it.type === 'event' ? n.events !== false : (n.events !== false || ((it.priority === 'urgent' || it.priority === 'high') && n.important !== false));
    const snooze = (it.snooze || {})[o.orig];
    if (snooze) {
      const at = new Date(snooze);
      if (at.getTime() > now) out.push({ key: `${o.key}:snz:${snooze}`, itemId: it.id, at, title: it.title, body: 'Recordatorio pospuesto', tag: o.key, url: `./?open=${encodeURIComponent(o.key)}` });
      continue;
    }
    if (kindOk && o.start) {
      const start = dateTime(o.date, o.start);
      for (const off of (it.alerts && it.alerts.length ? it.alerts : [0])) {
        const at = new Date(start.getTime() - off * 60000);
        if (at.getTime() <= now) continue;
        const when = off === 0 ? `Ahora · ${o.start}` : `${offsetLabel(off)} · ${o.start}`;
        out.push({ key: `${o.key}:${o.date}:${o.start}:${off}`, itemId: it.id, at, title: it.title, body: when + (it.type === 'task' ? ' · Tarea' : ''), tag: o.key, url: `./?open=${encodeURIComponent(o.key)}` });
      }
    }
    // Tarea importante sin hora: aviso a las 9:00 del día
    if (it.type === 'task' && !o.start && (it.priority === 'urgent' || it.priority === 'high') && n.important !== false) {
      const at = dateTime(o.date, '09:00');
      if (at.getTime() > now) out.push({ key: `${o.key}:imp:${o.date}`, itemId: it.id, at, title: it.title, body: 'Tarea importante para hoy', tag: o.key, url: `./?open=${encodeURIComponent(o.key)}` });
    }
  }
  // Fechas límite: aviso el día anterior a las 19:00 y el mismo día a las 9:00
  if (n.deadlines !== false) {
    for (const it of items) {
      if (it.deleted || !it.due || it.status === 'done' || it.notify === false) continue;
      for (const [d, t, txt] of [[addDays(it.due, -1), '19:00', 'Vence mañana'], [it.due, '09:00', 'Vence hoy']]) {
        const at = dateTime(d, t);
        if (at.getTime() > now && d <= to) out.push({ key: `${it.id}:due:${d}`, itemId: it.id, at, title: it.title, body: txt, tag: it.id + ':due', url: `./?open=${encodeURIComponent(it.id)}` });
      }
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

async function showLocal(n) {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) reg.showNotification(n.title, { body: n.body, tag: n.tag, icon: 'icons/icon-192.png', badge: 'icons/badge.png', data: { url: n.url, key: n.tag } });
    else new Notification(n.title, { body: n.body, tag: n.tag });
  } catch (e) { console.warn(e); }
}

let lastQueueSig = '';
export function reschedule() {
  const list = buildSchedule(store.items, store.settings);
  // avisos locales para las próximas 24 h mientras la app esté abierta (por si el push no está activo)
  timers.forEach(clearTimeout); timers = [];
  const pushActive = store.mode === 'cloud' && CONFIG.vapidPublicKey && localStorage.getItem('pm:push') === 'on';
  if (!pushActive && 'Notification' in window && Notification.permission === 'granted') {
    for (const n of list) {
      const ms = n.at.getTime() - Date.now();
      if (ms > 864e5) break;
      timers.push(setTimeout(() => showLocal(n), ms));
    }
  }
  if (store.mode === 'cloud') {
    const sig = list.map((n) => n.key).join('|');
    if (sig !== lastQueueSig) { lastQueueSig = sig; store.syncQueue(list).catch(console.warn); }
  }
  return list;
}

const b64 = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const raw = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...raw].map((c) => c.charCodeAt(0))); };

// Pide permiso y activa las notificaciones push en este dispositivo
export async function enablePush() {
  const s = notifSupport();
  if (!s.notification) throw new Error(s.ios && !s.standalone ? 'En iPhone primero tienes que añadir la app a la pantalla de inicio (Compartir → Añadir a pantalla de inicio) y abrirla desde ahí.' : 'Este navegador no admite notificaciones.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Has bloqueado las notificaciones. Actívalas en los ajustes del navegador para esta web.');
  if (store.mode === 'cloud' && CONFIG.vapidPublicKey && s.sw && s.push) {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(CONFIG.vapidPublicKey) });
    await store.savePushSubscription(sub);
    try { localStorage.setItem('pm:push', 'on'); } catch { }
    lastQueueSig = '';
    reschedule();
    return 'push';
  }
  reschedule();
  return 'local';
}

export async function disablePush() {
  try { localStorage.setItem('pm:push', 'off'); } catch { }
  const reg = await navigator.serviceWorker?.getRegistration();
  const sub = await reg?.pushManager?.getSubscription();
  if (sub) { await store.removePushSubscription(sub.endpoint); await sub.unsubscribe(); }
  reschedule();
}

export function testNotification() { showLocal({ title: 'Planing Me', body: 'Así te llegarán los avisos.', tag: 'test', url: './' }); }

export { toMin };
