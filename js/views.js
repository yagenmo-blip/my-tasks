// המסכים: היום, משימות, פגישות
const ui = { view: 'today', tab: 'open', area: '', q: '', mtab: 'next', person: '', mq: '', doneMax: 50 };
const STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l2.7 5.8 6.3.8-4.6 4.4 1.2 6.3L12 17.2 6.4 20.3l1.2-6.3L3 9.6l6.3-.8z"/></svg>';
const isOpen = t => t.status !== 'done' && t.status !== 'waiting';
const byDue = (a, b) => (a.due || '9') < (b.due || '9') ? -1 : (a.due || '9') > (b.due || '9') ? 1 : (b.high === true) - (a.high === true) || (str(a.time) || '99') .localeCompare(str(b.time) || '99') || str(a.createdAt).localeCompare(str(b.createdAt));
const byMeet = (a, b) => (str(a.date) + str(a.time)).localeCompare(str(b.date) + str(b.time));
const sec = (title, rows, cls = '') => rows.length ? `<section class="sec ${cls}"><h2>${title} <small>${rows.length}</small></h2>${rows.join('')}</section>` : '';
const pill = (act, val, text, on) => `<button data-act="${act}" data-v="${esc(val)}" data-fk="${act}-${esc(val)}" aria-pressed="${on}">${esc(text)}</button>`;

const filesN = o => Files.list(o).length === 1 ? 'קובץ אחד' : Files.list(o).length + ' קבצים';
function taskRow(t) {
  const now = today(), done = t.status === 'done', bits = [], subs = Array.isArray(t.subs) ? t.subs : [];
  if (done) { if (t.doneAt) bits.push('הושלמה ' + esc(dayName(iso(new Date(t.doneAt))))); }
  else if (isDate(t.due)) bits.push(`<span class="${t.due < now ? 'late' : ''}">${esc(dayName(t.due))}${isTime(t.time) ? ', ' + t.time : ''}</span>`);
  if (t.status === 'waiting') bits.push('ממתין ל' + esc(t.waitFor || 'תשובה') + (isDate(t.checkOn) ? `, לבדוק ${esc(dayName(t.checkOn))}` : ''));
  if (Store.areaName(t.area)) bits.push(esc(Store.areaName(t.area)));
  if (subs.length) bits.push(`${subs.filter(s => s.d).length} מתוך ${subs.length} שלבים`);
  if (Files.list(t).length) bits.push(filesN(t));
  const m = t.meetingId && Store.get('meetings/' + t.meetingId); if (m) bits.push('מפגישה: ' + esc(m.title));
  const star = t.star === now;
  return `<div class="item ${done ? 'done' : ''} ${t.high && !done ? 'hi' : ''}">
    <label class="chk"><input type="checkbox" data-act="done" data-key="${esc(t.key)}" data-fk="c-${esc(t.key)}" ${done ? 'checked' : ''} aria-label="הושלמה: ${esc(t.title)}"></label>
    <button class="main" data-act="open" data-key="${esc(t.key)}" data-fk="o-${esc(t.key)}"><b>${esc(t.title)}</b>${bits.length ? `<small>${bits.join(' · ')}</small>` : ''}</button>
    ${done && !star ? '' : `<button class="starb" data-act="star" data-key="${esc(t.key)}" data-fk="s-${esc(t.key)}" aria-pressed="${star}" aria-label="חשובה היום: ${esc(t.title)}">${STAR}</button>`}</div>`;
}
function meetRow(m) {
  const n = Store.tasks().filter(t => t.meetingId === m.key.split('/')[1] && t.status !== 'done').length;
  const near = m.date === today() || m.date === addDays(today(), 1), links = placeLinks(m.place); // ניווט מהרשימה: להיום ולמחר
  const bits = [m.people, m.place].filter(Boolean).map(esc);
  if (Files.list(m).length) bits.push(filesN(m));
  if (n) bits.push(n === 1 ? 'משימה פתוחה אחת' : n + ' משימות פתוחות');
  return `<div class="item"><div class="when">${isTime(m.time) ? m.time : ''}<small>${esc(dayName(m.date)) || 'בלי תאריך'}</small></div>
    <button class="main" data-act="open" data-key="${esc(m.key)}" data-fk="o-${esc(m.key)}"><b>${esc(m.title)}</b>${bits.length ? `<small>${bits.join(' · ')}</small>` : ''}</button></div>${near && links ? `<div class="row go-row">${links}</div>` : ''}`;
}

function todayView() {
  const now = today(), ts = Store.tasks().sort(byDue), ms = Store.meetings().sort(byMeet);
  const focus = ts.filter(t => t.star === now), rest = ts.filter(t => t.star !== now);
  const late = rest.filter(t => isOpen(t) && isDate(t.due) && t.due < now);
  const due = rest.filter(t => isOpen(t) && t.due === now);
  const chase = rest.filter(t => t.status === 'waiting' && (isDate(t.checkOn) ? t.checkOn : t.due || '9') <= now);
  const soon = rest.filter(t => isOpen(t) && t.due > now && t.due <= addDays(now, 3));
  const meets = ms.filter(m => m.date >= now && m.date <= addDays(now, 7));
  const noSum = ms.filter(m => isDate(m.date) && m.date >= addDays(now, -14) && (m.date < now || m.date === now && isTime(m.time) && m.time < nowTime()) && !str(m.summary).trim());
  const nLate = ts.filter(t => isOpen(t) && isDate(t.due) && t.due < now).length;
  const doneN = ts.filter(t => t.status === 'done' && t.doneAt && iso(new Date(t.doneAt)) === now).length;
  const nMeet = meets.filter(m => m.date === now).length;
  $('h-sub').textContent = [new Date().toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' }), nLate && (nLate === 1 ? 'משימה אחת באיחור' : nLate + ' באיחור'), nMeet && (nMeet === 1 ? 'פגישה אחת' : nMeet + ' פגישות'), doneN && `${doneN} הושלמו`].filter(Boolean).join(' · ');
  const body = sec('הכי חשוב היום', focus.map(taskRow)) + sec('באיחור', late.map(taskRow), 'hot') + sec('להיום', due.map(taskRow))
    + sec('לבדוק מה קורה עם', chase.map(taskRow)) + sec('פגישות בשבוע הקרוב', meets.map(meetRow)) + sec('פגישות שמחכות לסיכום', noSum.map(meetRow)) + sec('בשלושת הימים הבאים', soon.map(taskRow));
  if (!ts.length && !ms.length) return '<p class="empty">עוד אין כאן כלום. כתוב למעלה את הדבר הראשון שצריך לעשות, או פתח פגישה במסך הפגישות.</p>';
  const bd = Platform.backupDays(), nag = bd !== null && bd >= 14 && ts.length + ms.length >= 5 ? `<div class="remind"><span>${bd === Infinity ? 'עוד לא הורדת גיבוי.' : `הגיבוי האחרון היה לפני ${bd} ימים.`} המשימות שמורות רק במכשיר הזה.</span><button class="soft" data-act="backup">הורדת גיבוי</button></div>` : '';
  return nag + (focus.length || !(late.length + due.length) ? '' : '<p class="empty" style="padding-bottom:0">סמן בכוכב עד שלוש משימות שהכי חשוב לסיים היום.</p>') + (body || '<p class="empty">אין שום דבר דחוף להיום.</p>');
}

function tasksView() {
  const now = today(), q = ui.q.toLowerCase(), all = Store.tasks();
  const n = { open: all.filter(isOpen).length, waiting: all.filter(t => t.status === 'waiting').length, done: all.filter(t => t.status === 'done').length };
  $('h-sub').textContent = `${n.open} פתוחות · ${n.waiting} ממתינות לאחרים`;
  const ts = all.filter(t => (q || (ui.tab === 'open' ? isOpen(t) : t.status === ui.tab)) && (!ui.area || t.area === ui.area) && (!q || [t.title, t.notes, t.waitFor, ...(t.subs || []).map(s => s.t), ...Files.list(t).map(f => f.name)].some(x => str(x).toLowerCase().includes(q)))).sort(byDue);
  let body;
  if (q) body = sec('תוצאות חיפוש', ts.map(taskRow));
  else if (ui.tab === 'done') { ts.sort((a, b) => str(b.doneAt).localeCompare(str(a.doneAt))); body = sec('הושלמו', ts.slice(0, ui.doneMax).map(taskRow)) + (ts.length > ui.doneMax ? '<button class="soft more" data-act="more">הצגת עוד</button>' : ''); }
  else if (ui.tab === 'waiting') { const k = t => t.checkOn || '9'; ts.sort((a, b) => k(a) < k(b) ? -1 : 1); body = sec('ממתינות לאחרים', ts.map(taskRow)); }
  else { const w = addDays(now, 7), g = f => ts.filter(f).map(taskRow); body = sec('באיחור', g(t => t.due && t.due < now), 'hot') + sec('היום', g(t => t.due === now)) + sec('בשבוע הקרוב', g(t => t.due > now && t.due <= w)) + sec('בהמשך', g(t => t.due > w)) + sec('בלי תאריך', g(t => !t.due)); }
  return `<div class="tools"><input type="search" id="t-q" data-fk="t-q" value="${esc(ui.q)}" placeholder="חיפוש במשימות" aria-label="חיפוש במשימות">
    <div class="pills">${[['open', 'פתוחות'], ['waiting', 'ממתינות'], ['done', 'הושלמו']].map(([v, x]) => pill('tab', v, x, !q && ui.tab === v)).join('')}</div>
    <div class="pills wide">${pill('area', '', 'כל התחומים', !ui.area)}${Store.areas().map(a => pill('area', a.id, a.name, ui.area === a.id)).join('')}</div></div>`
    + (body || `<p class="empty">${q ? 'לא נמצאו משימות.' : 'אין כאן משימות.'}</p>`);
}

function meetingsView() {
  const now = today(), ms = Store.meetings().sort(byMeet), q = ui.mq.toLowerCase();
  const next = ms.filter(m => !isDate(m.date) || m.date >= now), past = ms.filter(m => isDate(m.date) && m.date < now).reverse();
  $('h-sub').textContent = `${next.length} קרובות · ${past.length} שהיו`;
  const ts = Store.tasks(), names = new Map();
  const bump = p => names.set(p, (names.get(p) || 0) + 1);
  ms.forEach(m => people(m.people).forEach(bump)); ts.forEach(t => { if (t.status === 'waiting' && str(t.waitFor).trim()) bump(t.waitFor.trim()); });
  let body;
  if (q) body = sec('תוצאות חיפוש', ms.filter(m => [m.title, m.people, m.agenda, m.summary, m.decisions, ...Files.list(m).map(f => f.name)].some(x => str(x).toLowerCase().includes(q))).reverse().map(meetRow)) || '<p class="empty">לא נמצאו פגישות.</p>';
  else if (ui.mtab === 'people') {
    if (!names.has(ui.person)) ui.person = '';
    const p = ui.person, mine = ms.filter(m => people(m.people).includes(p)), ids = new Set(mine.map(m => m.key.split('/')[1]));
    body = !names.size ? '<p class="empty">האנשים שתרשום כמשתתפים בפגישות יופיעו כאן, עם כל מה שסוכם איתם.</p>'
      : `<div class="pills" style="margin-top:18px">${[...names].sort((a, b) => b[1] - a[1]).map(([x]) => pill('person', x, x, x === p)).join('')}</div>` + (p
        ? sec('עדיין פתוח', ts.filter(t => t.status !== 'done' && (str(t.waitFor).trim() === p && t.status === 'waiting' || ids.has(t.meetingId))).sort(byDue).map(taskRow)) + sec('פגישות', mine.reverse().map(m => meetRow(m) + (str(m.decisions || m.summary).trim() ? `<p class="hint" style="white-space:pre-line;padding:4px 80px 10px 0">${esc(str(m.decisions).trim() || str(m.summary).trim())}</p>` : '')))
        : '<p class="empty">בחר אדם כדי לראות מה סוכם איתו ומה עוד פתוח.</p>');
  } else body = ui.mtab === 'next' ? sec('פגישות קרובות', next.map(meetRow)) || '<p class="empty">אין פגישות קרובות.</p>' : sec('פגישות שהיו', past.map(meetRow)) || '<p class="empty">עוד אין פגישות שהיו.</p>';
  return `<div class="tools"><input type="search" id="m-q" data-fk="m-q" value="${esc(ui.mq)}" placeholder="חיפוש בפגישות ובסיכומים" aria-label="חיפוש בפגישות">
    <button class="go" data-act="new-meeting" data-fk="nm">פגישה חדשה</button>${GCal.on() ? '<button class="soft" data-act="gcal" data-fk="gc" style="grid-column:1/-1;justify-self:start">ייבוא מיומן Google</button>' : ''}
    <div class="pills wide">${[['next', 'קרובות'], ['past', 'היו'], ['people', 'לפי אדם']].map(([v, x]) => pill('mtab', v, x, !q && ui.mtab === v)).join('')}</div></div>` + body;
}

function render() {
  $('h-title').textContent = { today: 'היום', tasks: 'משימות', meetings: 'פגישות' }[ui.view];
  document.querySelectorAll('nav a').forEach(a => a.hash === '#' + ui.view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  $('quick').hidden = ui.view === 'meetings';
  if (!Store.ready) return;
  const a = document.activeElement, fk = a?.dataset?.fk, pos = a?.selectionStart;
  $('view').innerHTML = { today: todayView, tasks: tasksView, meetings: meetingsView }[ui.view]();
  if (fk) { const el = [...$('view').querySelectorAll('[data-fk]')].find(e => e.dataset.fk === fk); el?.focus({ preventScroll: true }); if (el?.type === 'search') el.setSelectionRange(pos, pos); }
}
