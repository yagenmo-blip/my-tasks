// הפעלה, ניווט, הוספה מהירה, הגדרות וגיבוי
const App = {
  downloads: null, qd: '0',
  blankTask: () => ({ title: '', area: '', due: '', time: '', high: false, star: '', status: 'open', waitFor: '', checkOn: '', notes: '', subs: [], meetingId: '', createdAt: new Date().toISOString(), doneAt: '' }),
  blankMeeting: () => ({ title: '', date: today(), time: '', mins: 60, place: '', people: '', area: '', agenda: '', summary: '', decisions: '', createdAt: new Date().toISOString() }),
  setDone(key, done) {
    const t = Store.get(key); if (!t) return;
    const back = { status: t.status, doneAt: t.doneAt || '' };
    Store.change(key, done ? { status: 'done', doneAt: new Date().toISOString() } : { status: t.waitFor ? 'waiting' : 'open', doneAt: '' });
    if (done) toast('המשימה הושלמה', () => { Store.change(key, back); Editor.actions(); });
  },
  star(key) {
    const t = Store.get(key), now = today();
    if (t.star === now) return Store.change(key, { star: '' });
    if (Store.tasks().filter(x => x.star === now && x.status !== 'done').length >= 3) return toast('כבר בחרת שלוש משימות. הסר כוכב מאחת מהן קודם.');
    Store.change(key, { star: now });
  },
  async save(filename, data) {
    try { await this.downloads.save({ filename, data }); return true; } catch (e) { if (e?.code !== 'declined') toast(e?.code === 'host_unavailable' ? 'האפליקציה לא יכולה לשמור קבצים. פתח את הדף בדפדפן.' : 'הקובץ לא נשמר. נסה שוב.'); }
  },
  pills() { $('q-due').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.d === this.qd)); $('q-when').hidden = this.qd !== 'pick'; this.blank(); },
  blank() { ['q-date', 'q-time'].forEach(i => $(i).classList.toggle('blank', !$(i).value)); }, // שדה ריק מציג "בחר שעה", כי באייפון הוא נראה ריק לגמרי
  go() { const v = location.hash.slice(1); ui.view = ['today', 'tasks', 'meetings'].includes(v) ? v : 'today'; this.qd = ui.view === 'tasks' ? '' : '0'; this.pills(); render(); },
  areas() {
    $('areas').innerHTML = Store.areas().map(a => `<div class="line"><input type="text" data-area="${esc(a.id)}" value="${esc(a.name)}" aria-label="שם התחום"><button class="x" data-areax="${esc(a.id)}" aria-label="מחיקת התחום ${esc(a.name)}">מחיקה</button></div>`).join('');
  }
};

$('view').addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const { act, key, v } = b.dataset;
  if (act === 'done') return App.setDone(key, b.checked);
  if (act === 'open') return Editor.open(key);
  if (act === 'star') return App.star(key);
  if (act === 'new-meeting') return Editor.open('meetings/' + newId(), App.blankMeeting());
  if (act === 'gcal') return GCal.open();
  if (act === 'backup') return App.backup();
  if (act === 'more') ui.doneMax += 50;
  if (act === 'tab') { ui.tab = v; ui.q = ''; }
  if (act === 'area') ui.area = v;
  if (act === 'mtab') { ui.mtab = v; ui.mq = ''; }
  if (act === 'person') ui.person = ui.person === v ? '' : v;
  render();
});
$('view').addEventListener('input', e => {
  if (e.target.id === 't-q') ui.q = e.target.value; else if (e.target.id === 'm-q') ui.mq = e.target.value; else return;
  if (!e.isComposing) render();
});
$('q-due').onclick = e => { const b = e.target.closest('button'); if (!b) return; App.qd = b.dataset.d; App.pills(); if (App.qd === 'pick') { if (!$('q-date').value) $('q-date').value = today(); App.blank(); } };
$('q-when').addEventListener('input', () => App.blank());
$('q-when').addEventListener('change', () => App.blank());
$('q-when').addEventListener('click', e => { if (e.target.matches('input')) try { e.target.showPicker(); } catch {} });
$('quick').onsubmit = e => {
  e.preventDefault();
  const title = $('q-title').value.trim(); if (!title) return $('q-title').focus();
  if (!Store.ready) return toast('עוד רגע, הרשימה נטענת');
  const pick = App.qd === 'pick', time = pick ? $('q-time').value : '';
  const due = pick ? $('q-date').value || (time ? today() : '') : App.qd === '' ? '' : addDays(today(), Number(App.qd)), area = ui.view === 'tasks' ? ui.area : '';
  Store.create('tasks/' + newId(), { ...App.blankTask(), title, due, time, area });
  $('q-title').value = ''; $('q-time').value = ''; App.blank(); $('q-title').focus();
  toast('נוספה: ' + (due ? dayName(due) + (time ? ' בשעה ' + time : '') : 'בלי תאריך'));
};

$('ask-no').onclick = () => $('ask').close();
$('ask-ok').onclick = () => { $('ask').close(); askFn?.(); };
$('open-settings').onclick = () => { if (!Store.ready) return toast('עוד רגע, הרשימה נטענת'); App.areas(); $('settings').showModal(); };
$('set-close').onclick = () => $('settings').close();
$('areas').addEventListener('change', e => { const id = e.target.dataset.area, name = e.target.value.trim(); if (!id) return; if (!name) return App.areas(); Store.change('settings/main', { areas: Store.areas().map(a => a.id === id ? { ...a, name } : a) }); });
$('areas').addEventListener('click', e => {
  const id = e.target.dataset.areax; if (!id) return;
  const n = [...Store.tasks(), ...Store.meetings()].filter(t => t.area === id).length;
  const go = () => { if (ui.area === id) ui.area = ''; Store.change('settings/main', { areas: Store.areas().filter(a => a.id !== id) }); App.areas(); };
  n ? ask('מחיקת תחום', `${n} פריטים ישויכו ל"בלי תחום". הם עצמם לא יימחקו.`, 'מחיקה', go) : go();
});
$('area-add').onsubmit = e => { e.preventDefault(); const name = $('area-new').value.trim(); if (!name) return; Store.change('settings/main', { areas: [...Store.areas(), { id: 'a' + newId(), name }] }); $('area-new').value = ''; App.areas(); };
App.backup = async () => {
  const items = Object.fromEntries([...Store.tasks(), ...Store.meetings(), ...Store.list('settings')].map(({ key, ...d }) => [key, d])), json = JSON.stringify({ app: 'my-tasks', version: 1, items }, null, 1);
  const files = Files.on() ? [...Files.used().values()] : [];
  let name = `גיבוי_משימות_${today()}.json`, data = json;
  if (files.length) {
    toast('מכין גיבוי עם הקבצים…');
    try {
      data = await Zip.make([['data.json', async () => new TextEncoder().encode(json)], ...files.map(f => [`files/${f.id}/${str(f.name).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')}`, async () => { const r = await Files.get(f.id); return r ? new Uint8Array(r.data) : null; }])]);
      name = name.replace('.json', '.zip');
    } catch { return toast('הגיבוי לא הצליח. נסה שוב.'); }
  }
  if (await App.save(name, data)) { Platform.markBackup(); render(); }
};
$('backup').onclick = () => App.backup();
$('restore').onclick = e => { e.target.value = ''; };
$('restore').onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  let d, zip = null; try { if (/\.zip$/i.test(f.name) && Files.on()) { zip = await Zip.read(f); d = JSON.parse(new TextDecoder().decode(await zip.get('data.json')())); } else d = JSON.parse(await f.text()); } catch { d = null; }
  const ok = d?.app === 'my-tasks' && d.items && typeof d.items === 'object' ? Object.entries(d.items).filter(([k, v]) => /^(tasks|meetings|settings)\/[\w-]+$/.test(k) && v && typeof v === 'object' && !Array.isArray(v)) : [];
  if (!ok.length) { e.target.value = ''; return toast('זה לא קובץ גיבוי של המערכת'); }
  ask('טעינה מגיבוי', `${ok.length} פריטים ייטענו. פריטים קיימים יוחלפו בגרסה שבקובץ, ושום דבר לא יימחק.`, 'טעינה', async () => {
    if (zip) {
      const want = new Set(ok.flatMap(([, v]) => Files.list(v)).map(x => x.id)), type = new Map(ok.flatMap(([, v]) => Files.list(v)).map(x => [x.id, str(x.type)]));
      try { for (const [path, read] of zip) { const id = path.split('/')[1]; if (path.startsWith('files/') && want.has(id)) await Files.put(id, type.get(id), await read()); } } catch { return toast('הקבצים המצורפים לא נטענו. ייתכן שאין מספיק מקום במכשיר.'); }
    }
    for (const [k, v] of ok) { Store.change(k, v, 60000); await Store.flush(k); }
    $('restore').value = ''; App.areas(); toast('הגיבוי נטען');
  });
};

let queued = false;
Store.onChange = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; render(); if ($('sheet').open) { Editor.state(); Editor.actions(); } }); };
addEventListener('hashchange', () => App.go());
let day = today();
document.addEventListener('visibilitychange', () => { if (document.hidden) [...Store.pending.keys()].forEach(k => Store.flush(k)); else if (day !== today()) { day = today(); render(); } });
setInterval(() => { if (day !== today()) { day = today(); render(); } }, 60000);

async function start(kept) {
  if (location.protocol === 'file:') return location.replace(APP_URL); // פתיחה מהתיקייה במחשב מובילה לאתר
  if (kept?.pending) for (const [k, v, isNew] of kept.pending) { Store.pending.set(k, v); if (isNew) Store.fresh.add(k); }
  if (kept?.ui) Object.assign(ui, kept.ui);
  $('q-title').value = str(kept?.quick);
  const fromGoogle = GCal.takeReturn();
  App.go();
  if (kept?.when) { [App.qd, $('q-date').value, $('q-time').value] = kept.when; App.pills(); }
  const slow = setTimeout(() => { if (!Store.ready) $('view').innerHTML = '<p class="empty">עדיין לא ניתן להגיע לנתונים. בדוק את החיבור לאינטרנט ושאתה מחובר לחשבון Claude.</p>'; else notice('אין חיבור כרגע. ייתכן שהרשימה לא מעודכנת.'); }, 10000);
  const use = n => Platform.use(n);
  use('downloads').then(d => { App.downloads = d; $('backup').hidden = !d; if ($('sheet').open) Editor.cal(); });
  const db = await use('db');
  if (!db) { clearTimeout(slow); $('view').innerHTML = `<p class="empty">${Platform.inClaude ? 'כדי לראות את המשימות צריך להתחבר לחשבון Claude.' : 'הדפדפן חוסם שמירת נתונים. נסה לפתוח שלא בגלישה פרטית.'}</p>`; return; }
  let reopened = false, cleaned = false;
  Store.connect(db, cached => {
    if (!cached) { clearTimeout(slow); if ($('notice').textContent.startsWith('אין חיבור')) notice(''); }
    if (!cleaned && Files.on()) { cleaned = true; setTimeout(() => Files.clean(), 5000); }
    if (fromGoogle && !reopened) { reopened = true; GCal.open(); }
    if (kept?.ed && !reopened) { reopened = true; Editor.open(kept.ed[0], kept.ed[1], kept.ed[2]); }
  }, () => { clearTimeout(slow); notice('החיבור נותק. יש לפתוח את הדף מחדש.'); });
}
window.claude?.hot?.snapshot?.(() => ({ ui: { ...ui }, quick: $('q-title').value, when: [App.qd, $('q-date').value, $('q-time').value], pending: [...Store.pending].map(([k, v]) => [k, v, Store.fresh.has(k)]), ed: Editor.key && [Editor.key, Editor.draft, Editor.back] }));
if (window.claude?.hot?.ready) window.claude.hot.ready(start); else start(window.claude?.hot?.data);
