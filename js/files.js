// קבצים מצורפים. נשמרים במכשיר (IndexedDB); במשימה או בפגישה נשמרים רק השם והגודל.
const Files = {
  MAX: 50 * 1048576, db: null, urls: [],
  on() { return !Platform.inClaude && 'indexedDB' in window; },
  store(mode, fn) {
    this.db ??= new Promise((ok, no) => {
      const r = indexedDB.open('my-tasks-files', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('files', { keyPath: 'id' });
      r.onsuccess = () => ok(r.result); r.onerror = () => { this.db = null; no(r.error); };
    });
    return this.db.then(db => new Promise((ok, no) => {
      const tx = db.transaction('files', mode), q = fn(tx.objectStore('files'));
      tx.oncomplete = () => ok(q?.result); tx.onerror = tx.onabort = () => no(tx.error || q?.error);
    }));
  },
  put(id, type, data) { return this.store('readwrite', s => s.put({ id, type, data, at: Date.now() })); },
  get(id) { return this.store('readonly', s => s.get(id)); },
  list(o) { return Array.isArray(o?.files) ? o.files.filter(f => f && /^[\w-]+$/.test(f.id)) : []; },
  size(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; },
  isImage(f) { return /^image\/(jpeg|png|gif|webp|heic|heif|avif)$/.test(f.type); },

  async add(list) {
    const key = Editor.key, done = [];
    $('f-status').textContent = 'שומר…';
    for (const f of list) {
      if (f.size > this.MAX) { toast(`"${f.name}" גדול מדי. אפשר לצרף עד 50 MB לקובץ.`); continue; }
      const id = newId(), type = str(f.type) || 'application/octet-stream';
      try { await this.put(id, type, await f.arrayBuffer()); done.push({ id, name: f.name || 'קובץ', type, size: f.size }); }
      catch (e) { toast(e?.name === 'QuotaExceededError' ? 'אין מספיק מקום פנוי במכשיר.' : `לא הצלחתי לשמור את "${f.name}". נסה שוב.`); }
    }
    if (done.length) {
      if (Editor.key === key) Editor.set({ files: [...this.list(Editor.cur()), ...done] });
      else if (Store.get(key)) Store.change(key, { files: [...this.list(Store.get(key)), ...done] });
    }
    if (Editor.key === key) this.draw();
  },
  async draw() {
    const box = $('files'); if (!box) return;
    this.urls.forEach(u => URL.revokeObjectURL(u)); this.urls = [];
    if ($('f-status')) $('f-status').textContent = '';
    const fs = this.list(Editor.cur());
    box.innerHTML = fs.map(f => `<div class="line"><button class="fopen" data-fopen="${esc(f.id)}"><span class="thumb" data-thumb="${esc(f.id)}" aria-hidden="true">${esc((str(f.name).split('.').pop() || '').slice(0, 4).toUpperCase())}</span><span class="fname"><bdi>${esc(f.name)}</bdi><small>${this.size(Number(f.size) || 0)}</small></span></button><button class="x" data-fdel="${esc(f.id)}" aria-label="הסרת ${esc(f.name)}">הסרה</button></div>`).join('');
    for (const f of fs) if (this.isImage(f)) {
      const r = await this.get(f.id).catch(() => null), el = box.querySelector(`[data-thumb="${f.id}"]`);
      if (!r || !el) continue;
      const img = new Image(); img.alt = ''; img.src = URL.createObjectURL(new Blob([r.data], { type: f.type })); this.urls.push(img.src);
      img.onload = () => el.replaceChildren(img);
    }
  },
  async open(id) {
    const f = this.list(Editor.cur()).find(x => x.id === id), r = await this.get(id).catch(() => null);
    if (!f) return;
    if (!r) return toast('הקובץ לא נמצא במכשיר הזה. הוא נשמר במכשיר שבו צורף.');
    const blob = new Blob([r.data], { type: f.type });
    if (!this.isImage(f)) return this.send(f, blob);
    const url = URL.createObjectURL(blob), img = $('view-img');
    img.onerror = () => { $('viewer').close(); this.send(f, blob); };
    img.onload = () => { if (!$('viewer').open) $('viewer').showModal(); };
    img.alt = f.name; img.src = url; $('view-name').textContent = f.name;
    $('view-save').onclick = () => this.send(f, blob);
    $('viewer').onclose = () => { img.onerror = img.onload = null; img.removeAttribute('src'); URL.revokeObjectURL(url); };
  },
  async send(f, blob) { // באייפון: תפריט השיתוף. בשאר המכשירים: הורדה ופתיחה
    if (Help.device() === 'ios') {
      const file = new File([blob], f.name, { type: f.type });
      if (navigator.canShare?.({ files: [file] })) try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; }
    }
    Platform.saveFile({ filename: f.name, data: blob }); toast('הקובץ ירד. אפשר לפתוח אותו מההורדות.');
  },
  remove(id) {
    const key = Editor.key, all = this.list(Editor.cur()), f = all.find(x => x.id === id); if (!f) return;
    Editor.set({ files: all.filter(x => x.id !== id) }); this.draw();
    toast('הקובץ הוסר', () => { if (Editor.key === key) { Editor.set({ files: [...this.list(Editor.cur()), f] }); this.draw(); } else if (Store.get(key)) Store.change(key, { files: [...this.list(Store.get(key)), f] }); });
  },
  used() { return new Map([...Store.tasks(), ...Store.meetings()].flatMap(o => this.list(o)).map(f => [f.id, f])); },
  async clean() { // מוחק מהמכשיר קבצים שהוסרו לפני יותר מיממה
    const used = this.used();
    await this.store('readwrite', s => { s.openCursor().onsuccess = e => { const c = e.target.result; if (!c) return; if (!used.has(c.key) && Date.now() - c.value.at > 864e5) c.delete(); c.continue(); }; }).catch(() => {});
  },
  html() {
    return !this.on() ? '' : `<h3>קבצים ותמונות</h3><div id="files"></div><div class="row"><label class="soft file">צירוף קובץ או תמונה<input type="file" id="f-add" multiple></label><span class="hint" id="f-status" role="status"></span></div>`;
  }
};

// קובץ ZIP פשוט לגיבוי שכולל קבצים. אפשר לפתוח אותו גם במחשב.
const Zip = {
  table: Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }),
  crc(u) { let c = ~0; for (let i = 0; i < u.length; i++) c = this.table[(c ^ u[i]) & 255] ^ (c >>> 8); return ~c >>> 0; },
  head(sig, name, crc, size, at) {
    const c = at !== undefined, v = new DataView(new ArrayBuffer(c ? 46 : 30)); let p = 0;
    const w = (n, b) => { b === 4 ? v.setUint32(p, n, true) : v.setUint16(p, n, true); p += b; };
    w(sig, 4); if (c) w(20, 2); w(20, 2); w(0x800, 2); w(0, 2); w(0, 2); w(0x21, 2); w(crc, 4); w(size, 4); w(size, 4); w(name.length, 2); w(0, 2);
    if (c) { w(0, 2); w(0, 2); w(0, 2); w(0, 4); w(at, 4); }
    return v.buffer;
  },
  async make(entries) { // entries: [שם, פונקציה שמחזירה Uint8Array או null]
    const parts = [], dir = []; let pos = 0, n = 0;
    for (const [path, read] of entries) {
      const u = await read(); if (!u) continue;
      const name = new TextEncoder().encode(path), crc = this.crc(u);
      parts.push(this.head(0x04034b50, name, crc, u.length), name, new Blob([u]));
      dir.push(this.head(0x02014b50, name, crc, u.length, pos), name); pos += 30 + name.length + u.length; n++;
    }
    const d = new Blob(dir), v = new DataView(new ArrayBuffer(22));
    v.setUint32(0, 0x06054b50, true); v.setUint16(8, n, true); v.setUint16(10, n, true); v.setUint32(12, d.size, true); v.setUint32(16, pos, true);
    return new Blob([...parts, d, v.buffer], { type: 'application/zip' });
  },
  async read(file) {
    const from = Math.max(0, file.size - 65557), t = new DataView(await file.slice(from).arrayBuffer());
    let e = t.byteLength - 22; while (e >= 0 && t.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) return null;
    const size = t.getUint32(e + 12, true), at = t.getUint32(e + 16, true), v = new DataView(await file.slice(at, at + size).arrayBuffer()), out = new Map();
    for (let p = 0; p + 46 <= v.byteLength && v.getUint32(p, true) === 0x02014b50;) {
      const method = v.getUint16(p + 10, true), len = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), off = v.getUint32(p + 42, true);
      if (method !== 0) return null;
      const name = new TextDecoder().decode(new Uint8Array(v.buffer, p + 46, nl));
      out.set(name, async () => { const h = new DataView(await file.slice(off, off + 30).arrayBuffer()), s = off + 30 + h.getUint16(26, true) + h.getUint16(28, true); return file.slice(s, s + len).arrayBuffer(); });
      p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return out;
  }
};
$('s-body').addEventListener('change', e => { if (e.target.id === 'f-add') { const l = [...e.target.files]; e.target.value = ''; if (l.length) Files.add(l); } });
$('s-body').addEventListener('click', e => {
  const o = e.target.closest('[data-fopen]'), d = e.target.closest('[data-fdel]');
  if (o) Files.open(o.dataset.fopen); if (d) Files.remove(d.dataset.fdel);
});
$('view-close').onclick = () => $('viewer').close();
