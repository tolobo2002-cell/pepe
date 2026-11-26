// Almacén de datos: guarda en el dispositivo al instante y sincroniza con Supabase si hay cuenta.
import { CONFIG } from './config.js';
import { today, addDays } from './dates.js';

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2));
const nowISO = () => new Date().toISOString();

export const DEFAULT_CATEGORIES = [
  { name: 'Estudios', color: '#6366F1' },
  { name: 'Trabajo', color: '#0EA5E9' },
  { name: 'Gimnasio y deporte', color: '#10B981' },
  { name: 'Vida personal', color: '#EC4899' },
  { name: 'Eventos y compromisos', color: '#F59E0B' },
  { name: 'Finanzas y gestiones', color: '#14B8A6' },
  { name: 'Otros', color: '#94A3B8' },
];

export const DEFAULT_SETTINGS = {
  name: '',
  theme: 'light',
  dayStart: 7, dayEnd: 23,
  colorBy: 'category',
  defaultAlert: 15,
  maxLoadHours: 8,
  bufferMin: 10,
  breaks: [{ label: 'Comida', start: '14:00', end: '15:00' }],
  notif: { events: true, important: true, deadlines: true, reminders: true, recurring: true },
};

const safe = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } },
  del(k) { try { localStorage.removeItem(k); } catch { } },
};

export const hasBackend = () => !!(CONFIG.supabaseUrl && CONFIG.supabaseAnonKey && window.supabase);

class Store extends EventTarget {
  constructor() {
    super();
    this.user = null; this.sb = null; this.mode = 'local';
    this.data = { categories: [], items: [], settings: { ...DEFAULT_SETTINGS }, settingsUpdatedAt: null };
    this.dirty = { items: new Set(), categories: new Set(), settings: false };
    this.syncState = 'idle'; this.flushTimer = null; this.channel = null;
  }
  get key() { return 'pm:v1:' + (this.user ? this.user.id : 'local'); }

  init() {
    if (hasBackend()) {
      this.sb = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } });
    }
  }

  // ---------- sesión ----------
  async currentSession() {
    if (!this.sb) return null;
    const { data } = await this.sb.auth.getSession();
    return data.session;
  }
  async signIn(email, password) { const r = await this.sb.auth.signInWithPassword({ email, password }); if (r.error) throw r.error; return r.data; }
  async signUp(email, password, name) {
    const r = await this.sb.auth.signUp({ email, password, options: { data: { name }, emailRedirectTo: location.origin + location.pathname } });
    if (r.error) throw r.error; return r.data;
  }
  async resetPassword(email) { const r = await this.sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }); if (r.error) throw r.error; }
  async signOut() { if (this.channel) this.sb.removeChannel(this.channel); await this.sb.auth.signOut(); this.user = null; }

  // ---------- carga ----------
  loadLocal(seedExamples) {
    const saved = safe.get(this.key);
    if (saved) {
      this.data = { ...this.data, ...saved, settings: { ...DEFAULT_SETTINGS, ...saved.settings, notif: { ...DEFAULT_SETTINGS.notif, ...(saved.settings || {}).notif } } };
      const d = safe.get(this.key + ':dirty');
      if (d) this.dirty = { items: new Set(d.items), categories: new Set(d.categories), settings: d.settings };
    } else {
      this.data.categories = DEFAULT_CATEGORIES.map((c, i) => ({ id: uid(), ...c, position: i, updatedAt: nowISO() }));
      this.data.categories.forEach((c) => this.dirty.categories.add(c.id));
      if (seedExamples) this.data.items = exampleItems(this.data.categories);
      this.persist();
    }
  }

  async startLocal() { this.mode = 'local'; this.user = null; this.loadLocal(true); this.emit(); }

  async startUser(user) {
    this.mode = 'cloud'; this.user = user;
    this.loadLocal(false);
    if (!this.data.settings.name && user.user_metadata && user.user_metadata.name) this.data.settings.name = user.user_metadata.name;
    this.emit();
    await this.pull();
    this.subscribe();
    this.flush();
    window.addEventListener('online', () => this.flush());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') this.pull(); });
  }

  persist() {
    safe.set(this.key, this.data);
    safe.set(this.key + ':dirty', { items: [...this.dirty.items], categories: [...this.dirty.categories], settings: this.dirty.settings });
  }
  emit() { this.dispatchEvent(new Event('change')); }
  setSync(s) { this.syncState = s; this.dispatchEvent(new Event('sync')); }

  // ---------- lectura ----------
  get items() { return this.data.items.filter((i) => !i.deleted); }
  get categories() { return this.data.categories.filter((c) => !c.deleted).sort((a, b) => (a.position ?? 0) - (b.position ?? 0)); }
  get settings() { return this.data.settings; }
  item(id) { return this.data.items.find((i) => i.id === id); }
  category(id) { return this.data.categories.find((c) => c.id === id && !c.deleted) || null; }

  // ---------- escritura ----------
  saveItem(item) {
    item.updatedAt = nowISO();
    const i = this.data.items.findIndex((x) => x.id === item.id);
    if (i >= 0) this.data.items[i] = item; else { item.createdAt = item.createdAt || item.updatedAt; this.data.items.push(item); }
    this.dirty.items.add(item.id); this.changed();
    return item;
  }
  deleteItem(id) { const it = this.item(id); if (!it) return; it.deleted = true; this.saveItem(it); }
  saveCategory(c) {
    c.updatedAt = nowISO();
    const i = this.data.categories.findIndex((x) => x.id === c.id);
    if (i >= 0) this.data.categories[i] = c; else this.data.categories.push(c);
    this.dirty.categories.add(c.id); this.changed();
  }
  deleteCategory(id, moveTo) {
    for (const it of this.data.items) if (it.categoryId === id) { it.categoryId = moveTo || null; it.updatedAt = nowISO(); this.dirty.items.add(it.id); }
    const c = this.data.categories.find((x) => x.id === id); if (c) { c.deleted = true; this.saveCategory(c); }
  }
  updateSettings(patch) {
    Object.assign(this.data.settings, patch);
    this.data.settingsUpdatedAt = nowISO(); this.dirty.settings = true; this.changed();
  }
  replaceAll(data) { this.data = data; data.items.forEach((i) => this.dirty.items.add(i.id)); data.categories.forEach((c) => this.dirty.categories.add(c.id)); this.dirty.settings = true; this.changed(); }

  changed() {
    this.persist(); this.emit();
    if (this.mode === 'cloud') { clearTimeout(this.flushTimer); this.flushTimer = setTimeout(() => this.flush(), 700); }
  }

  // ---------- sincronización ----------
  async pull() {
    if (this.mode !== 'cloud' || !navigator.onLine) return;
    try {
      this.setSync('syncing');
      const [it, ca, pr] = await Promise.all([
        this.sb.from('items').select('id,data,updated_at,deleted'),
        this.sb.from('categories').select('id,data,updated_at,deleted'),
        this.sb.from('profiles').select('settings,updated_at').maybeSingle(),
      ]);
      if (it.error) throw it.error; if (ca.error) throw ca.error;
      this.mergeRows('items', it.data); this.mergeRows('categories', ca.data);
      if (pr.data && pr.data.settings && (!this.dirty.settings || (this.data.settingsUpdatedAt || '') < pr.data.updated_at)) {
        this.data.settings = { ...DEFAULT_SETTINGS, ...pr.data.settings, notif: { ...DEFAULT_SETTINGS.notif, ...pr.data.settings.notif } };
        this.data.settingsUpdatedAt = pr.data.updated_at; this.dirty.settings = false;
      } else if (!pr.data) this.dirty.settings = true;
      if (!ca.data.length && !this.data.categories.length) this.loadLocal(false);
      this.persist(); this.emit();
      this.setSync('ok');
    } catch (e) { console.warn('pull', e); this.setSync('error'); }
  }

  mergeRows(kind, rows) {
    const list = this.data[kind];
    for (const r of rows) {
      const remote = { ...r.data, id: r.id, updatedAt: r.updated_at, deleted: !!r.deleted };
      const i = list.findIndex((x) => x.id === r.id);
      if (i < 0) list.push(remote);
      else if ((list[i].updatedAt || '') < r.updated_at) { list[i] = remote; this.dirty[kind].delete(r.id); }
    }
  }

  async flush() {
    if (this.mode !== 'cloud' || !navigator.onLine || this.flushing) return;
    const ids = [...this.dirty.items], cids = [...this.dirty.categories], s = this.dirty.settings;
    if (!ids.length && !cids.length && !s) { this.setSync('ok'); return; }
    this.flushing = true; this.setSync('syncing');
    try {
      const uidv = this.user.id;
      const row = (x) => { const { id, updatedAt, deleted, ...data } = x; return { id, user_id: uidv, data, updated_at: updatedAt, deleted: !!deleted }; };
      if (cids.length) {
        const rows = cids.map((id) => this.data.categories.find((c) => c.id === id)).filter(Boolean).map(row);
        const r = await this.sb.from('categories').upsert(rows); if (r.error) throw r.error;
        cids.forEach((id) => this.dirty.categories.delete(id));
      }
      if (ids.length) {
        const rows = ids.map((id) => this.item(id)).filter(Boolean).map(row);
        const r = await this.sb.from('items').upsert(rows); if (r.error) throw r.error;
        ids.forEach((id) => this.dirty.items.delete(id));
      }
      if (s) {
        const r = await this.sb.from('profiles').upsert({ user_id: uidv, settings: this.data.settings, updated_at: this.data.settingsUpdatedAt || nowISO() });
        if (r.error) throw r.error; this.dirty.settings = false;
      }
      this.persist(); this.setSync('ok');
      this.dispatchEvent(new Event('flushed'));
    } catch (e) { console.warn('flush', e); this.setSync('error'); setTimeout(() => this.flush(), 15000); }
    finally { this.flushing = false; }
  }

  subscribe() {
    if (this.channel) this.sb.removeChannel(this.channel);
    const f = `user_id=eq.${this.user.id}`;
    const on = (kind) => (p) => { if (p.new && p.new.id) { this.mergeRows(kind, [p.new]); this.persist(); this.emit(); } };
    this.channel = this.sb.channel('pm-' + this.user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'items', filter: f }, on('items'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'categories', filter: f }, on('categories'))
      .subscribe();
  }

  // ---------- notificaciones push (cola en el servidor) ----------
  async savePushSubscription(sub) {
    if (this.mode !== 'cloud') return;
    const json = sub.toJSON();
    const r = await this.sb.from('push_subscriptions').upsert({ user_id: this.user.id, endpoint: json.endpoint, subscription: json, user_agent: navigator.userAgent.slice(0, 200) }, { onConflict: 'endpoint' });
    if (r.error) throw r.error;
  }
  async removePushSubscription(endpoint) { if (this.mode === 'cloud') await this.sb.from('push_subscriptions').delete().eq('endpoint', endpoint); }
  async syncQueue(list) {
    if (this.mode !== 'cloud' || !navigator.onLine) return;
    const uidv = this.user.id;
    const del = await this.sb.from('notification_queue').delete().eq('user_id', uidv).is('sent_at', null);
    if (del.error) { console.warn(del.error); return; }
    if (!list.length) return;
    const rows = list.map((n) => ({ user_id: uidv, key: n.key, item_id: n.itemId, fire_at: n.at.toISOString(), title: n.title, body: n.body, url: n.url, tag: n.tag }));
    for (let i = 0; i < rows.length; i += 200) {
      const r = await this.sb.from('notification_queue').upsert(rows.slice(i, i + 200), { onConflict: 'user_id,key', ignoreDuplicates: true });
      if (r.error) { console.warn(r.error); return; }
    }
  }
}

export const store = new Store();

// Ejemplos que solo aparecen en el modo de prueba sin cuenta
function exampleItems(cats) {
  const c = (n) => cats.find((x) => x.name.startsWith(n)).id;
  const t = today();
  const base = { notes: '', alerts: [15], notify: true, repeat: { freq: 'none', interval: 1, days: [], until: null }, exceptions: {}, example: true, status: 'pending', priority: 'none' };
  const mk = (o) => ({ ...base, id: uid(), createdAt: nowISO(), updatedAt: nowISO(), ...o });
  return [
    mk({ type: 'event', title: 'Clase online: Gestión de inventarios', date: t, start: '09:00', end: '10:30', categoryId: c('Estudios'), priority: 'high', fixed: true }),
    mk({ type: 'task', title: 'Repasar tema 4 de logística', date: t, start: '11:00', end: '12:30', categoryId: c('Estudios'), priority: 'medium', duration: 90 }),
    mk({ type: 'event', title: 'Gimnasio: pierna', date: t, start: '18:30', end: '19:45', categoryId: c('Gimnasio'), repeat: { freq: 'weekly', interval: 1, days: [1, 3, 5], until: null } }),
    mk({ type: 'task', title: 'Cerrar proveedores del próximo Homecoming', date: t, start: '16:00', end: '17:00', categoryId: c('Trabajo'), priority: 'urgent', due: addDays(t, 1), duration: 60 }),
    mk({ type: 'task', title: 'Diseñar post de Instagram de la Peña', date: addDays(t, 1), categoryId: c('Trabajo'), priority: 'medium', duration: 45 }),
    mk({ type: 'reminder', title: 'Pagar la cuota del gimnasio', date: addDays(t, 2), start: '10:00', categoryId: c('Finanzas'), priority: 'high', alerts: [60] }),
    mk({ type: 'event', title: 'Cena con amigos', date: addDays(t, 2), start: '21:30', end: '23:30', categoryId: c('Vida personal') }),
    mk({ type: 'task', title: 'Entregar actividad 2 UNIR', date: addDays(t, 4), categoryId: c('Estudios'), priority: 'urgent', due: addDays(t, 4), duration: 120 }),
    mk({ type: 'event', title: 'Reunión socios Peña de bares', date: addDays(t, 5), start: '19:00', end: '20:30', categoryId: c('Eventos'), priority: 'high', fixed: true }),
    mk({ type: 'task', title: 'Revisar gastos del mes', date: null, categoryId: c('Finanzas'), priority: 'low', duration: 30 }),
  ];
}
