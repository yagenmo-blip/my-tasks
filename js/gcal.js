// ייבוא פגישות מיומן Google. קריאה בלבד, ורק כשלוחצים על הכפתור.
const GOOGLE_CLIENT_ID = '317293376927-0ovedg206m4bhe3p8ipk6esq0afo4nvn.apps.googleusercontent.com'; // מזהה ציבורי, לא סיסמה
const GCal = {
  SCOPE: 'https://www.googleapis.com/auth/calendar.events.readonly', STATE: 'my-tasks:google-state',
  token: null, until: 0, error: '', events: [], days: '30',
  on() { return !Platform.inClaude && !!GOOGLE_CLIENT_ID; },

  // חזרה ממסך האישור של Google: לוקחים את האישור הזמני ומנקים אותו מהכתובת
  takeReturn() {
    const h = new URLSearchParams(location.hash.slice(1));
    if (!h.has('state') || !(h.has('access_token') || h.has('error'))) return false;
    history.replaceState(null, '', location.pathname + '#meetings');
    let want = null; try { want = localStorage.getItem(this.STATE); localStorage.removeItem(this.STATE); } catch {}
    if (!want || want !== h.get('state')) return false;
    if (h.has('error')) this.error = h.get('error') === 'access_denied' ? 'לא אושרה גישה ליומן. אפשר לנסות שוב.' : 'החיבור ל-Google לא הצליח. נסה שוב.';
    else { this.token = h.get('access_token'); this.until = Date.now() + (Number(h.get('expires_in')) || 3000) * 1000 - 60000; }
    return true;
  },
  signIn() {
    const state = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem(this.STATE, state); } catch { return toast('הדפדפן חוסם שמירת נתונים'); }
    location.href = 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({ client_id: GOOGLE_CLIENT_ID, redirect_uri: APP_URL, response_type: 'token', scope: this.SCOPE, state });
  },
  open() {
    if (this.error) { this.show(`<p>${esc(this.error)}</p><button class="go" id="g-login">חיבור ליומן Google</button>`); this.error = ''; }
    else if (this.token && Date.now() < this.until) this.load();
    else this.show('<p>כדי לראות את הפגישות שביומן צריך לאשר לאפליקציה לקרוא אותו. תעבור לרגע לאתר של Google ותחזור לכאן.</p><p class="hint">קריאה בלבד: האפליקציה לא יכולה לשנות או למחוק דבר ביומן.</p><button class="go" id="g-login">חיבור ליומן Google</button>');
  },
  show(html) {
    $('gcal-body').innerHTML = html; $('gcal-save').hidden = true;
    if ($('g-login')) $('g-login').onclick = () => this.signIn();
    if (!$('gcal').open) $('gcal').showModal();
  },
  range() {
    const s = toDate(today()), e = new Date(s);
    if (this.days === 'past') s.setDate(s.getDate() - 14); else e.setDate(e.getDate() + Number(this.days));
    if (this.days === 'past') e.setDate(e.getDate() + 1);
    return [s, e];
  },
  async load() {
    this.show('<p class="hint">טוען את היומן…</p>');
    const [from, to] = this.range(), asked = this.days;
    try {
      let items = [], page = '';
      do {
        const q = new URLSearchParams({ timeMin: from.toISOString(), timeMax: to.toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '250', fields: 'nextPageToken,items(id,status,summary,start,end,location,hangoutLink,eventType,attendees(email,displayName,self,resource,responseStatus))', ...(page && { pageToken: page }) });
        const r = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events?' + q, { headers: { Authorization: 'Bearer ' + this.token } });
        if (r.status === 401) { this.token = null; return this.open(); }
        if (!r.ok) throw new Error(r.status);
        const d = await r.json(); items.push(...(d.items || [])); page = d.nextPageToken;
      } while (page && items.length < 1000);
      if (asked !== this.days) return;
      this.events = items.map(e => this.convert(e)).filter(Boolean);
      this.list();
    } catch (e) {
      this.show(`<p>${e.message === '403' ? 'Google לא אישר את הקריאה. התחבר שוב, ובמסך האישור סמן את הגישה ליומן.' : 'לא הצלחתי לקרוא את היומן. בדוק את החיבור לאינטרנט ונסה שוב.'}</p><button class="go" id="g-login">חיבור מחדש</button>`);
    }
  },
  convert(e) {
    const skip = ['workingLocation', 'birthday', 'focusTime', 'outOfOffice'];
    if (!e.id || !e.start || e.status === 'cancelled' || skip.includes(e.eventType) || e.attendees?.some(a => a.self && a.responseStatus === 'declined')) return null;
    const timed = !!e.start.dateTime, s = timed ? new Date(e.start.dateTime) : null, f = timed && e.end?.dateTime ? new Date(e.end.dateTime) : null;
    const g = { title: str(e.summary).trim() || 'ללא כותרת', date: timed ? iso(s) : str(e.start.date), time: timed ? `${String(s.getHours()).padStart(2, '0')}:${String(s.getMinutes()).padStart(2, '0')}` : '', mins: f ? Math.max(5, Math.round((f - s) / 6e4)) : 60, place: str(e.location).trim() || str(e.hangoutLink) };
    if (!isDate(g.date)) return null;
    const ppl = (e.attendees || []).filter(a => !a.self && !a.resource).map(a => str(a.displayName || a.email).replace(/[,;\n]/g, ' ').trim()).filter(Boolean).join(', ');
    const key = 'meetings/g-' + e.id.replace(/[^\w-]/g, '_').slice(-150), old = Store.get(key);
    const diff = old ? Object.keys(g).filter(k => g[k] !== old.g?.[k]) : [];
    const twin = !old && Store.meetings().some(m => m.title.trim() === g.title && m.date === g.date && str(m.time) === g.time);
    return { key, g, ppl, diff, state: old ? (diff.length ? 'changed' : 'saved') : twin ? 'saved' : 'new' };
  },
  list() {
    const note = { changed: 'השתנתה ביומן. השמירה תעדכן אותה, והסיכום יישאר', saved: 'כבר באפליקציה' };
    const opts = [['7', 'השבוע הקרוב'], ['30', 'החודש הקרוב'], ['90', 'שלושת החודשים הקרובים'], ['past', 'השבועיים האחרונים']];
    const free = this.events.filter(e => e.state !== 'saved').length;
    this.show(`<label class="f">תקופה<select id="g-days">${opts.map(([v, t]) => `<option value="${v}" ${v === this.days ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`
      + (free > 1 ? '<label class="row"><input type="checkbox" class="tick" id="g-all"> סימון הכול</label>' : '')
      + (this.events.length ? `<div>${this.events.map((e, i) => `<label class="item pick ${e.state === 'saved' ? 'off' : ''}"><span class="chk"><input type="checkbox" data-g="${i}" ${e.state === 'saved' ? 'disabled' : ''} ${e.state === 'changed' ? 'checked' : ''}></span><span class="when">${e.g.time}<small>${esc(dayName(e.g.date))}</small></span><span class="main"><b>${esc(e.g.title)}</b><small>${[note[e.state], e.ppl, e.g.place].filter(Boolean).map(esc).join(' · ')}</small></span></label>`).join('')}</div>` : '<p class="empty">אין פגישות ביומן בתקופה הזאת.</p>'));
    $('g-days').onchange = e => { this.days = e.target.value; if (Date.now() < this.until) this.load(); else this.open(); };
    if ($('g-all')) $('g-all').onchange = e => { document.querySelectorAll('#gcal [data-g]:not(:disabled)').forEach(c => c.checked = e.target.checked); this.count(); };
    this.count();
  },
  count() {
    const n = document.querySelectorAll('#gcal [data-g]:checked').length;
    $('gcal-save').hidden = !n; $('gcal-save').textContent = n === 1 ? 'שמירת פגישה אחת' : `שמירת ${n} פגישות`;
  },
  save() {
    const picked = [...document.querySelectorAll('#gcal [data-g]:checked')].map(c => this.events[c.dataset.g]);
    for (const e of picked) {
      if (e.state === 'changed') Store.change(e.key, { ...Object.fromEntries(e.diff.map(k => [k, e.g[k]])), g: e.g });
      else Store.create(e.key, { ...App.blankMeeting(), ...e.g, people: e.ppl, g: e.g });
    }
    $('gcal').close(); if (this.days === 'past') ui.mtab = 'past'; else ui.mtab = 'next'; render();
    toast(picked.length === 1 ? 'הפגישה נשמרה' : `${picked.length} פגישות נשמרו`);
  }
};
$('gcal-close').onclick = () => $('gcal').close();
$('gcal-save').onclick = () => GCal.save();
$('gcal-body').addEventListener('change', e => { if (e.target.dataset.g) GCal.count(); });
