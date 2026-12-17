// הוספה ליומן: קובץ ICS (אייפון, Outlook) או קישור ליומן Google
const Calendar = {
  event(key, o) {
    const meet = key.startsWith('meetings/'), date = meet ? o.date : o.due;
    if (!isDate(date)) return null;
    const timed = isTime(o.time);
    const start = toDate(date, timed ? o.time : '00:00');
    const end = timed ? new Date(start.getTime() + (meet ? Number(o.mins) || 60 : 15) * 6e4) : toDate(addDays(date, 1));
    return { uid: key.replace('/', '-'), title: o.title || 'ללא כותרת', place: meet ? str(o.place) : '', timed, start, end };
  },
  ics(ev, before) {
    const utc = d => d.toISOString().replace(/[-:]|\.\d{3}/g, ''), day = d => iso(d).replace(/-/g, '');
    const t = s => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
    const trig = ev.timed ? `-PT${before}M` : before >= 1440 ? '-PT15H' : 'PT9H'; // יום שלם: התראה ב-9:00
    const fold = l => { const out = []; let cur = '', n = 0; for (const c of l) { const b = new TextEncoder().encode(c).length; if (n + b > 73) { out.push(cur); cur = ' '; n = 1; } cur += c; n += b; } return [...out, cur].join('\r\n'); };
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//My Tasks//HE', 'BEGIN:VEVENT', 'UID:' + ev.uid + '@my-tasks', 'DTSTAMP:' + utc(new Date()),
      ev.timed ? 'DTSTART:' + utc(ev.start) : 'DTSTART;VALUE=DATE:' + day(ev.start), ev.timed ? 'DTEND:' + utc(ev.end) : 'DTEND;VALUE=DATE:' + day(ev.end),
      'SUMMARY:' + t(ev.title), ...(ev.place ? ['LOCATION:' + t(ev.place)] : []),
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + t(ev.title), 'TRIGGER:' + trig, 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].map(fold).join('\r\n');
  },
  google(ev) {
    const f = d => ev.timed ? d.toISOString().replace(/[-:]|\.\d{3}/g, '') : iso(d).replace(/-/g, '');
    return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: ev.title, dates: `${f(ev.start)}/${f(ev.end)}`, ...(ev.place && { location: ev.place }) });
  }
};
