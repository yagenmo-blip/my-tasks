// שמירת נתונים: עותק מקומי של מה שבענן + תור שינויים שעוד לא נשמרו
const DEFAULT_AREAS = ['משפחה', 'בית', 'כספים', 'מיזמים', 'עבודה'].map((name, i) => ({ id: 'a' + (i + 1), name }));
const COLS = ['tasks', 'meetings', 'settings'];
const Store = {
  db: null, ready: false, server: new Map(), pending: new Map(), fresh: new Set(), made: new Map(),
  busy: new Set(), timers: new Map(), seen: new Set(), onChange() {},

  get(key) { return this.server.has(key) || this.pending.has(key) ? { ...this.server.get(key), ...this.pending.get(key) } : null; },
  list(col) {
    const keys = new Set([...this.server.keys(), ...this.fresh].filter(k => k.startsWith(col + '/')));
    return [...keys].map(k => ({ ...this.get(k), key: k }));
  },
  tasks() { return this.list('tasks'); },
  meetings() { return this.list('meetings'); },
  areas() { const a = this.get('settings/main')?.areas; return Array.isArray(a) ? a.filter(x => x && x.id && x.name) : DEFAULT_AREAS; },
  areaName(id) { return this.areas().find(a => a.id === id)?.name || ''; },
  saving() { return this.pending.size > 0; },

  create(key, data) { this.fresh.add(key); this.change(key, data); },
  change(key, fields, delay = 0) {
    if (!this.server.has(key) && !this.pending.has(key)) this.fresh.add(key);
    this.pending.set(key, { ...this.pending.get(key), ...fields });
    clearTimeout(this.timers.get(key));
    this.timers.set(key, setTimeout(() => this.flush(key), delay));
    this.onChange();
  },
  async flush(key) {
    clearTimeout(this.timers.get(key));
    if (this.busy.has(key) || !this.db) return;
    this.busy.add(key);
    let tries = 0;
    while (this.pending.has(key)) {
      const sent = { ...this.pending.get(key) }, isNew = this.fresh.has(key);
      try {
        await this.db.doc(key)[isNew ? 'set' : 'update'](sent);
        tries = 0;
        this.server.set(key, { ...this.server.get(key), ...sent });
        if (isNew) { this.fresh.delete(key); this.made.set(key, Date.now()); }
        const now = { ...this.pending.get(key) };
        for (const k in sent) if (now[k] === sent[k]) delete now[k];
        if (Object.keys(now).length) this.pending.set(key, now); else this.pending.delete(key);
      } catch (e) {
        if (e?.code === 'unavailable' || e?.code === 'resource_exhausted') {
          if (++tries === 2) notice('השינוי עוד לא נשמר. מנסה שוב, נא לא לסגור את הדף.');
          await wait(Math.min(20000, 1000 * 2 ** tries) * (0.7 + Math.random() * 0.6));
          continue;
        }
        this.pending.delete(key); this.fresh.delete(key); this.failed(e);
      }
    }
    this.busy.delete(key);
    if (!this.pending.size && $('notice').textContent.startsWith('השינוי עוד')) notice('');
    this.onChange();
  },
  failed(e) {
    notice(e?.code === 'quota_exceeded' ? 'נגמר המקום ברשימה. אפשר למחוק משימות ישנות שהושלמו.'
      : e?.code === 'invalid_argument' ? 'השינוי לא נשמר. ייתכן שהפריט נמחק במכשיר אחר.'
      : 'החיבור נותק והשינוי לא נשמר. יש לפתוח את הדף מחדש.');
  },
  async remove(key) {
    const copy = this.get(key);
    clearTimeout(this.timers.get(key));
    while (this.busy.has(key)) await wait(50);
    this.pending.delete(key); this.made.delete(key);
    if (this.fresh.delete(key)) { this.onChange(); return copy; }
    try { await this.db.doc(key).delete(); this.server.delete(key); } catch (e) { this.failed(e); return null; }
    this.onChange(); return copy;
  },

  connect(db, done, lost) {
    this.db = db;
    for (const col of COLS) db.collection(col).limit(1000).onSnapshot(snap => {
      const cached = snap.metadata.fromCache;
      if (cached && snap.empty) return;
      const keep = [...this.made].filter(([k, t]) => k.startsWith(col + '/') && Date.now() - t < 10000).map(([k]) => [k, this.server.get(k)]);
      for (const k of [...this.server.keys()]) if (k.startsWith(col + '/')) this.server.delete(k);
      for (const [k, v] of keep) if (v) this.server.set(k, v);
      snap.docs.forEach(d => { this.server.set(`${col}/${d.id}`, d.data()); this.made.delete(`${col}/${d.id}`); });
      this.seen.add(col);
      if (this.seen.size === COLS.length) { this.ready = true; done(cached); }
      this.onChange();
    }, lost);
    [...this.pending.keys()].forEach(k => this.flush(k));
  }
};
