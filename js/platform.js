// איפה האפליקציה רצה: בתוך Claude (נתונים בחשבון) או באתר ברשת (נתונים במכשיר)
const APP_URL = 'https://yagenmo-blip.github.io/my-tasks/';
const Platform = {
  inClaude: typeof window.claude?.use === 'function',
  installed: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true,
  prompt: null,
  KEY: 'my-tasks:data', BACKUP: 'my-tasks:last-backup',

  async use(name) {
    if (this.inClaude) return window.claude.use(name).catch(() => null);
    return name === 'db' ? this.localDb() : name === 'downloads' ? { save: f => this.saveFile(f) } : null;
  },
  localDb() {
    const read = () => JSON.parse(localStorage.getItem(this.KEY) || '{}'), subs = [];
    try { read(); localStorage.setItem('my-tasks:test', '1'); localStorage.removeItem('my-tasks:test'); } catch { return null; }
    navigator.storage?.persist?.().catch(() => {});
    const tell = () => subs.forEach(f => f());
    addEventListener('storage', e => { if (e.key === this.KEY) tell(); });
    const write = async fn => {
      const d = read(); fn(d);
      try { localStorage.setItem(this.KEY, JSON.stringify(d)); } catch { throw Object.assign(new Error('storage'), { code: 'quota_exceeded' }); }
      tell();
    };
    return {
      doc: key => ({
        set: v => write(d => { d[key] = v; }),
        update: v => write(d => { if (!d[key]) throw Object.assign(new Error('missing'), { code: 'invalid_argument' }); Object.assign(d[key], v); }),
        delete: () => write(d => { delete d[key]; })
      }),
      collection: col => ({ limit: () => ({ onSnapshot: next => {
        const f = () => { const d = read(), docs = Object.keys(d).filter(k => k.startsWith(col + '/')).map(k => ({ id: k.slice(col.length + 1), data: () => d[k] })); next({ docs, empty: !docs.length, metadata: { fromCache: false } }); };
        subs.push(f); f();
      } }) })
    };
  },
  async saveFile({ filename, data }) {
    const type = data instanceof Blob ? data.type : filename.endsWith('.ics') ? 'text/calendar' : 'application/json';
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: data instanceof Blob ? type : type + ';charset=utf-8' })); a.download = filename;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  },
  backupDays() { // כמה ימים עברו מהגיבוי האחרון, רק כשהנתונים שמורים במכשיר
    if (this.inClaude) return null;
    try { const t = Number(localStorage.getItem(this.BACKUP)); return t ? Math.floor((Date.now() - t) / 864e5) : Infinity; } catch { return null; }
  },
  markBackup() { if (!this.inClaude) try { localStorage.setItem(this.BACKUP, Date.now()); } catch {} }
};

addEventListener('beforeinstallprompt', e => { e.preventDefault(); Platform.prompt = e; });
addEventListener('appinstalled', () => { Platform.prompt = null; $('install').hidden = true; toast('האפליקציה נוספה'); });
if (!Platform.inClaude && 'serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
