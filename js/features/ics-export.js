import { addD, addMin, dow, fa, getLocalTimeZone, iso, nextDow, pad, today, toMin } from '../core/date.js';
import { catOf, S } from '../core/state.js';
import { allWeeks } from '../core/storage.js';
import { isMobile, pushActive, remMin } from './reminders.js';

const icsEsc = (s) =>
  String(s == null ? '' : s)
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
const ENC = new TextEncoder();

function icsFold(line) {
  if (ENC.encode(line).length <= 74) return line;
  const out = [];
  let cur = '';
  let len = 0;
  for (const ch of line) {
    const b = ENC.encode(ch).length;
    if (len + b > 74) {
      out.push(cur);
      cur = ' ' + ch;
      len = 1 + b;
    } else {
      cur += ch;
      len += b;
    }
  }
  out.push(cur);
  return out.join('\r\n');
}

const icsDT = (d, t) => d.replace(/-/g, '') + 'T' + (t || '00:00').replace(':', '') + '00';
const icsD = (d) => d.replace(/-/g, '');
const icsStamp = () => new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];

const alarm = (trig, text) => ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + icsEsc(text), 'TRIGGER' + trig, 'END:VALARM'];

function vevent(o, tz) {
  const L = ['BEGIN:VEVENT', 'UID:' + o.uid + '@planner.local', 'DTSTAMP:' + icsStamp()];
  if (o.allDay) {
    L.push('DTSTART;VALUE=DATE:' + icsD(o.date), 'DTEND;VALUE=DATE:' + icsD(addD(o.date, 1)));
  } else {
    const [ed, et] = o.end && toMin(o.end) > toMin(o.start) ? [o.date, o.end] : addMin(o.date, o.start, o.dur || 30);
    if (tz === 'Asia/Tehran') {
      L.push('DTSTART;TZID=Asia/Tehran:' + icsDT(o.date, o.start), 'DTEND;TZID=Asia/Tehran:' + icsDT(ed, et));
    } else {
      // Floating local time respects any device timezone cleanly
      L.push('DTSTART:' + icsDT(o.date, o.start), 'DTEND:' + icsDT(ed, et));
    }
  }
  if (o.rrule) L.push('RRULE:' + o.rrule);
  L.push('SUMMARY:' + icsEsc(o.title));
  if (o.loc) L.push('LOCATION:' + icsEsc(o.loc));
  if (o.desc) L.push('DESCRIPTION:' + icsEsc(o.desc));
  if (o.cat) L.push('CATEGORIES:' + icsEsc(o.cat));
  (o.alarms || []).forEach((a) => L.push(...alarm(a, o.title)));
  L.push('END:VEVENT');
  return L;
}

export function icsDoc(events) {
  const tz = getLocalTimeZone();
  const L = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Planner//Barnamerizi 2.0//FA',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:' + icsEsc(S.settings.title || 'برنامه‌ریز'),
    'X-WR-TIMEZONE:' + tz
  ];
  if (tz === 'Asia/Tehran') {
    L.push(
      'BEGIN:VTIMEZONE',
      'TZID:Asia/Tehran',
      'BEGIN:STANDARD',
      'DTSTART:19700101T000000',
      'TZOFFSETFROM:+0330',
      'TZOFFSETTO:+0330',
      'TZNAME:+0330',
      'END:STANDARD',
      'END:VTIMEZONE'
    );
  }
  events.forEach((e) => L.push(...vevent(e, tz)));
  L.push('END:VCALENDAR');
  return L.map(icsFold).join('\r\n') + '\r\n';
}

const dlTitle = (x) => (/^(حذفی|پایان‌ترم|امتحان|میان‌ترم|کوئیز)/.test(x.title) ? x.title : x.type + ': ' + x.title);

export function icsGroups() {
  const t0 = today();
  const tm = S.D.term;
  const rb = S.settings.remind.before || 10;
  const until = tm.end && tm.end >= t0 ? icsD(tm.end) + 'T235959Z' : null;
  const classes = tm.classes
    .filter((c) => !c.sample && c.start)
    .map((c) => {
      const first = nextDow(tm.start && tm.start > t0 ? tm.start : t0, c.day);
      return {
        uid: 'class-' + c.id,
        title: c.title,
        date: first,
        start: c.start,
        end: c.end,
        loc: c.room,
        desc: c.teacher ? 'استاد: ' + c.teacher : '',
        cat: 'کلاس',
        rrule: 'FREQ=WEEKLY' + (until ? ';UNTIL=' + until : ';COUNT=16'),
        alarms: [':-PT' + rb + 'M']
      };
    })
    .filter(() => until || !tm.end);
  const exams = tm.deadlines
    .filter((x) => !x.sample && !x.done && x.date >= t0)
    .map((x) =>
      x.time
        ? { uid: 'dl-' + x.id, title: dlTitle(x), date: x.date, start: x.time, dur: 120, desc: x.course || '', cat: x.type, alarms: [':-P1D', ':-PT1H'] }
        : { uid: 'dl-' + x.id, title: dlTitle(x), date: x.date, allDay: true, desc: x.course || '', cat: x.type, alarms: [':-PT4H', ';RELATED=START:PT7H'] }
    );
  const ws = allWeeks();
  const tasks = [];
  for (const b of Object.values(ws)) {
    for (const x of b.tasks) {
      if (x.sample || x.done || !x.start || x.date < t0) continue;
      const m = remMin(x);
      tasks.push({
        uid: 'task-' + x.id,
        title: x.title,
        date: x.date,
        start: x.start,
        end: x.end,
        dur: x.est || 30,
        desc: x.notes || '',
        cat: catOf(x.cat).name,
        alarms: m == null || !S.settings.remind.on ? [] : [':-PT' + m + 'M']
      });
    }
  }
  const routines = S.settings.routines
    .filter((r) => r.start && r.days.length)
    .map((r) => {
      let d = t0;
      for (let i = 0; i < 7 && !r.days.includes(dow(d)); i++) d = addD(d, 1);
      return {
        uid: 'routine-' + r.id,
        title: r.title,
        date: d,
        start: r.start,
        end: r.end,
        cat: catOf(r.cat).name,
        rrule: 'FREQ=WEEKLY;BYDAY=' + r.days.map((w) => BYDAY[w]).join(',') + ';UNTIL=' + icsD(addD(t0, 182)) + 'T235959Z',
        alarms: S.settings.remind.on ? [':-PT' + rb + 'M'] : []
      };
    });
  const reminders = pushActive().map((p) => {
    const d = new Date(p.at);
    return {
      uid: 'rem-' + p.tid,
      title: p.text,
      date: iso(d),
      start: pad(d.getHours()) + ':' + pad(d.getMinutes()),
      dur: 15,
      cat: 'یادآور',
      alarms: [':PT0M']
    };
  });
  return { classes, exams, tasks, routines, reminders };
}

export const icsSel = { classes: true, exams: true, tasks: true, routines: false, reminders: true };

export async function saveFile(name, text, type) {
  const blob = new Blob([text], { type: type + ';charset=utf-8' });
  try {
    const file = new File([blob], name, { type });
    if (isMobile && navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
      return 'shared';
    }
  } catch (e) {
    if (e && e.name === 'AbortError') return 'cancel';
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'saved';
}

export async function exportICS(evs, name, toast) {
  if (!evs.length) {
    toast('موردی برای افزودن به تقویم نیست');
    return;
  }
  const r = await saveFile(name, icsDoc(evs), 'text/calendar');
  if (r !== 'cancel') toast(fa(evs.length) + ' مورد در فایل تقویم آماده شد');
}


/**
 * Two-Way Calendar Import: parse standard .ics (iCalendar) files into planner tasks or term exams
 */
export function parseICS(text) {
  if (!text || typeof text !== 'string') return [];
  // Unfold CRLF + space/tab continuation lines
  const unfolded = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const lines = unfolded.split(/\r?\n/);
  const events = [];
  let cur = null;

  const parseDateVal = (val) => {
    const m = val.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/);
    if (!m) return { date: '', time: '' };
    const date = `${m[1]}-${m[2]}-${m[3]}`;
    const time = m[4] ? `${m[4]}:${m[5]}` : '';
    return { date, time };
  };

  const unesc = (s) =>
    s
      .replace(/\\n/gi, '\n')
      .replace(/\\,/g, ',')
      .replace(/\\;/g, ';')
      .replace(/\\\\/g, '\\')
      .trim();

  for (const raw of lines) {
    const line = raw.trim();
    if (line === 'BEGIN:VEVENT') {
      cur = { title: '', date: '', start: '', end: '', notes: '', url: '' };
      continue;
    }
    if (line === 'END:VEVENT') {
      if (cur && cur.title && cur.date) events.push(cur);
      cur = null;
      continue;
    }
    if (!cur) continue;
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const key = line.slice(0, idx).split(';')[0].toUpperCase();
    const val = line.slice(idx + 1);
    if (key === 'SUMMARY') cur.title = unesc(val);
    else if (key === 'DTSTART') {
      const p = parseDateVal(val);
      cur.date = p.date;
      cur.start = p.time;
    } else if (key === 'DTEND') {
      const p = parseDateVal(val);
      cur.end = p.time;
    } else if (key === 'LOCATION' && val.trim()) {
      cur.notes = (cur.notes ? cur.notes + '\n' : '') + 'مکان: ' + unesc(val);
    } else if (key === 'DESCRIPTION' && val.trim()) {
      cur.notes = (cur.notes ? cur.notes + '\n' : '') + unesc(val);
    } else if (key === 'URL' && /^https?:\/\//i.test(val.trim())) {
      cur.url = val.trim();
    }
  }
  return events;
}
