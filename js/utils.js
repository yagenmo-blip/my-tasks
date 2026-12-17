// כלי עזר: תאריכים, טקסט והודעות
const $ = id => document.getElementById(id);
const str = v => typeof v === 'string' ? v : '';
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const wait = ms => new Promise(r => setTimeout(r, ms));
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const isDate = v => /^\d{4}-\d{2}-\d{2}$/.test(v), isTime = v => /^\d{2}:\d{2}$/.test(v);

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => iso(new Date());
const toDate = (s, t = '00:00') => { const [y, m, d] = s.split('-').map(Number), [h, n] = t.split(':').map(Number); return new Date(y, m - 1, d, h, n); };
const addDays = (s, n) => { const d = toDate(s); d.setDate(d.getDate() + n); return iso(d); };
const nowTime = () => new Date().toTimeString().slice(0, 5);
function dayName(s) {
  if (!isDate(s)) return '';
  const t = today();
  if (s === t) return 'היום'; if (s === addDays(t, 1)) return 'מחר'; if (s === addDays(t, -1)) return 'אתמול';
  const o = { weekday: 'short', day: 'numeric', month: 'numeric' };
  if (s.slice(0, 4) !== t.slice(0, 4)) o.year = 'numeric';
  return toDate(s).toLocaleDateString('he-IL', o);
}
const people = s => [...new Set(str(s).split(/[,;\n]/).map(p => p.trim()).filter(Boolean))];

// כפתורי ניווט לכתובת, או פתיחת קישור אם הפגישה מקוונת
function placeLinks(place) {
  const p = str(place).trim(); if (!p) return '';
  const a = (href, text) => `<a class="soft" target="_blank" rel="noopener" href="${esc(href)}">${text}</a>`;
  const url = p.match(/https:\/\/\S+/);
  if (url) return a(url[0], 'פתיחת הקישור');
  if (/^(ב?זום|zoom|teams|טימס|google meet|meet|(שיחת )?(טלפון|וידאו)|טלפוני(ת)?|אונליין|online|מקוו?ן|מקוונת)$/i.test(p)) return '';
  const q = encodeURIComponent(p);
  return a('https://waze.com/ul?q=' + q + '&navigate=yes', 'ניווט ב-Waze') + a('https://www.google.com/maps/dir/?api=1&destination=' + q, 'ניווט ב-Google Maps');
}

let toastT;
function toast(msg, undo) {
  const t = $('toast'), b = t.querySelector('button');
  t.querySelector('span').textContent = msg;
  b.hidden = !undo; b.onclick = () => { t.hidden = true; undo(); };
  const open = document.querySelector('dialog[open]');
  (open || document.body).append(t);      // כדי שההודעה תיראה גם מעל חלון פתוח
  t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => t.hidden = true, undo ? 6000 : 3000);
}
function notice(msg) { $('notice').textContent = msg; $('notice').hidden = !msg; }
let askFn;
function ask(title, text, ok, fn) { $('ask-h').textContent = title; $('ask-p').textContent = text; $('ask-ok').textContent = ok; askFn = fn; $('ask').showModal(); }
