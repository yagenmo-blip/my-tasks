// עריכת משימה או פגישה. כל שינוי נשמר לבד.
const Editor = {
  key: null, draft: null, back: null,
  cur() { return this.draft || Store.get(this.key) || {}; },
  set(fields, delay = 0) {
    if (this.draft) { Object.assign(this.draft, fields); if (this.draft.title.trim()) this.commit(); }
    else if (Store.get(this.key)) Store.change(this.key, fields, delay);
    this.state();
  },
  commit(name) { if (!this.draft) return; const d = this.draft; this.draft = null; if (!d.title.trim()) d.title = name; Store.create(this.key, d); },
  state() { $('s-state').textContent = this.draft ? '' : Store.saving() ? 'שומר…' : 'נשמר'; },

  open(key, draft = null, back = null) {
    this.key = key; this.draft = draft; this.back = back;
    if (!draft && !Store.get(key)) return;
    const meet = key.startsWith('meetings/');
    $('s-head').textContent = draft ? (meet ? 'פגישה חדשה' : 'משימה חדשה') : meet ? 'פגישה' : 'משימה';
    $('s-body').innerHTML = `<div class="form">${meet ? this.meeting() : this.task()}</div>`;
    this.subs(); this.actions(); Files.draw(); this.cal(); this.state();
    if (!$('sheet').open) $('sheet').showModal();
    $('sheet').scrollTop = 0;
    if (draft) $('f-title').focus(); else $('s-close').focus();
  },
  inp(f, label, type = 'text', extra = '') { return `<label class="f">${label}<input id="f-${f}" data-f="${f}" type="${type}" value="${esc(this.cur()[f] ?? '')}" ${extra}></label>`; },
  area(f, label, ph = '') { return `<label class="f">${label}<textarea id="f-${f}" data-f="${f}" placeholder="${ph}">${esc(this.cur()[f] ?? '')}</textarea></label>`; },
  areaSel() { const v = this.cur().area; return `<label class="f">תחום<select id="f-area" data-f="area"><option value="">בלי תחום</option>${Store.areas().map(a => `<option value="${esc(a.id)}" ${a.id === v ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></label>`; },

  task() {
    const t = this.cur(), w = t.status === 'waiting', m = t.meetingId && Store.get('meetings/' + t.meetingId);
    return this.inp('title', 'משימה', 'text', 'class="big"')
      + `<div class="two">${this.inp('due', 'תאריך יעד', 'date')}${this.inp('time', 'שעה (לא חובה)', 'time')}${this.areaSel()}</div>
      <div class="row"><label class="row"><input type="checkbox" class="tick" id="f-high" ${t.high ? 'checked' : ''}> דחוף</label>
      <label class="row"><input type="checkbox" class="tick" id="f-wait" ${w ? 'checked' : ''}> ממתין למישהו אחר</label></div>
      <div class="two" id="waitbox" ${w ? '' : 'hidden'}>${this.inp('waitFor', 'ממתין ל')}${this.inp('checkOn', 'לבדוק שוב ב', 'date')}</div>
      <h3>שלבים</h3><div id="subs"></div><form class="row" id="sub-add"><input id="sub-new" aria-label="שלב חדש" placeholder="שלב חדש"><button class="soft">הוספה</button></form>`
      + this.area('notes', 'הערות') + Files.html() + (m ? `<button class="soft" id="to-meeting">מתוך הפגישה: ${esc(m.title)}</button>` : '')
      + '<div class="cal" id="cal"></div><button class="x" id="del">מחיקת המשימה</button>';
  },
  meeting() {
    return this.inp('title', 'נושא הפגישה', 'text', 'class="big"')
      + `<div class="two">${this.inp('date', 'תאריך', 'date')}${this.inp('time', 'שעה', 'time')}${this.inp('mins', 'משך בדקות', 'number', 'min="5" step="5" inputmode="numeric"')}</div>`
      + this.inp('people', 'משתתפים (מופרדים בפסיק)') + `${this.inp('place', 'כתובת, או קישור לפגישה מקוונת', 'text', 'placeholder="רחוב, מספר ועיר"')}<div class="row" id="nav-links"></div>${this.areaSel()}` + '<div class="cal" id="cal"></div>'
      + this.area('agenda', 'לפני הפגישה: על מה צריך לדבר') + this.area('summary', 'סיכום') + this.area('decisions', 'מה הוחלט')
      + `<h3>משימות המשך</h3><p class="hint">כל משימה נכנסת גם לרשימת המשימות שלך.</p><div id="actions"></div>
      <form id="act-add" class="form" style="padding:0"><input id="act-new" aria-label="משימת המשך" placeholder="מה צריך לעשות?"><div class="two"><label class="f">עד<input id="act-due" type="date"></label><label class="f">באחריות מישהו אחר?<input id="act-who" placeholder="שם, או להשאיר ריק"></label></div><button class="soft">הוספת משימה</button></form>${Files.html()}
      <button class="x" id="del">מחיקת הפגישה</button>`;
  },
  subs() {
    if (!$('subs')) return;
    $('subs').innerHTML = (this.cur().subs || []).map((s, i) => `<div class="line"><label class="chk"><input type="checkbox" data-sub="${i}" ${s.d ? 'checked' : ''} aria-label="${esc(s.t)}"></label><span>${esc(s.t)}</span><button class="x" data-subx="${i}" aria-label="מחיקת השלב ${esc(s.t)}">מחיקה</button></div>`).join('');
  },
  actions() {
    if (!$('actions')) return;
    const id = this.key.split('/')[1];
    $('actions').innerHTML = Store.tasks().filter(t => t.meetingId === id).sort((a, b) => str(a.createdAt).localeCompare(str(b.createdAt))).map(t => `<div class="item ${t.status === 'done' ? 'done' : ''}"><label class="chk"><input type="checkbox" data-adone="${esc(t.key)}" ${t.status === 'done' ? 'checked' : ''} aria-label="הושלמה: ${esc(t.title)}"></label><button class="main" data-aopen="${esc(t.key)}"><b>${esc(t.title)}</b><small>${[esc(dayName(t.due)), t.status === 'waiting' ? 'באחריות ' + esc(t.waitFor) : ''].filter(Boolean).join(' · ')}</small></button></div>`).join('');
  },
  cal() {
    if ($('nav-links')) { const h = placeLinks(this.cur().place); $('nav-links').innerHTML = h; $('nav-links').hidden = !h; }
    const box = $('cal'); if (!box) return;
    const meet = this.key.startsWith('meetings/'), ev = Calendar.event(this.key, this.cur()), old = $('cal-before'), kind = ev?.timed ? 'timed' : 'day', was = old?.dataset.kind === kind ? old.value : meet && ev?.timed ? '30' : '0';
    if (!ev) { box.innerHTML = '<h3>תזכורת ביומן</h3><p class="hint">בחר תאריך כדי להוסיף ליומן ולקבל תזכורת בטלפון.</p>'; return; }
    const opts = ev.timed ? [['0', 'בזמן'], ['15', '15 דקות לפני'], ['30', 'חצי שעה לפני'], ['60', 'שעה לפני'], ['1440', 'יום לפני']] : [['0', 'באותו יום ב-9:00'], ['1440', 'יום לפני ב-9:00']];
    box.innerHTML = `<h3>תזכורת ביומן</h3>${App.downloads ? `<div class="row"><select id="cal-before" data-kind="${kind}" aria-label="מתי להזכיר">${opts.map(([v, x]) => `<option value="${v}" ${v === was ? 'selected' : ''}>${x}</option>`).join('')}</select><button class="soft" id="cal-ics">הוספה ליומן הטלפון</button></div>` : ''}
      <div class="row"><a class="soft" id="cal-g" target="_blank" rel="noopener" href="${esc(Calendar.google(ev))}">הוספה ליומן Google</a></div>
      <p class="hint">ביומן Google התזכורת תהיה לפי ברירת המחדל שלך שם. אם המועד משתנה כאן, צריך לעדכן גם ביומן.</p>`;
  },
  close() {
    const d = this.draft;
    if (d) { const has = ['notes', 'due', 'date', 'people', 'agenda', 'summary', 'decisions', 'waitFor', 'place'].some(f => str(d[f]).trim() && !(f === 'date' && d.date === today())) || d.subs?.length || d.files?.length; if (has) this.commit('ללא כותרת'); }
    this.draft = null;
    if (Store.pending.has(this.key)) Store.flush(this.key);
    const b = this.back; this.back = null;
    if (b && Store.get(b)) return this.open(b);
    this.key = null; $('sheet').close(); render();
  }
};

$('s-close').onclick = () => Editor.close();
$('sheet').addEventListener('cancel', e => { e.preventDefault(); Editor.close(); });
$('s-body').addEventListener('input', e => {
  const f = e.target.dataset.f; if (!f) return;
  const v = f === 'mins' ? Number(e.target.value) || 60 : e.target.value;
  if (f === 'title' && !v.trim() && !Editor.draft) return;   // לא שומרים כותרת ריקה
  Editor.set({ [f]: v }, e.target.matches('textarea,[type=text]') ? 700 : 0);
  if (['title', 'due', 'date', 'time', 'mins', 'place'].includes(f)) Editor.cal();
});
$('s-body').addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'f-high') Editor.set({ high: t.checked });
  if (t.id === 'f-wait') { $('waitbox').hidden = !t.checked; Editor.set({ status: t.checked ? 'waiting' : 'open' }); if (t.checked) $('f-waitFor').focus(); }
  if (t.dataset.sub) { const s = Editor.cur().subs.map((x, i) => i == t.dataset.sub ? { ...x, d: t.checked } : x); Editor.set({ subs: s }); }
  if (t.dataset.adone) App.setDone(t.dataset.adone, t.checked);
});
$('s-body').addEventListener('submit', e => {
  e.preventDefault();
  if (e.target.id === 'sub-add') { const v = $('sub-new').value.trim(); if (!v) return; Editor.set({ subs: [...(Editor.cur().subs || []), { t: v, d: false }] }); $('sub-new').value = ''; Editor.subs(); }
  if (e.target.id === 'act-add') {
    const v = $('act-new').value.trim(), who = $('act-who').value.trim(), due = $('act-due').value; if (!v) return;
    Editor.commit('פגישה ללא שם');
    Store.create('tasks/' + newId(), { ...App.blankTask(), title: v, due, area: Editor.cur().area || '', meetingId: Editor.key.split('/')[1], ...(who && { status: 'waiting', waitFor: who, checkOn: due }) });
    e.target.reset(); Editor.actions(); $('act-new').focus();
  }
});
$('s-body').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.subx) { Editor.set({ subs: Editor.cur().subs.filter((_, i) => i != b.dataset.subx) }); Editor.subs(); }
  if (b.dataset.aopen) Editor.open(b.dataset.aopen, null, Editor.key);
  if (b.id === 'to-meeting') Editor.open('meetings/' + Editor.cur().meetingId);
  if (b.id === 'cal-ics') { const ev = Calendar.event(Editor.key, Editor.cur()); App.save((Editor.key.startsWith('meetings/') ? 'פגישה' : 'משימה') + `_${iso(ev.start)}.ics`, Calendar.ics(ev, Number($('cal-before').value))); }
  if (b.id === 'del') {
    const meet = Editor.key.startsWith('meetings/'), key = Editor.key;
    const go = async () => { Editor.draft = null; const isD = !Store.get(key); $('sheet').close(); Editor.key = null; Editor.back = null; if (isD) return; const copy = await Store.remove(key); if (copy) toast(meet ? 'הפגישה נמחקה' : 'המשימה נמחקה', () => Store.create(key, copy)); };
    if (meet && Store.get(key)) ask('מחיקת פגישה', 'הפגישה והסיכום שלה יימחקו. משימות ההמשך יישארו ברשימה.', 'מחיקה', go); else go();
  }
});
