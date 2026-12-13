export const $ = (s, r = document) => r.querySelector(s);

const FA = '۰۱۲۳۴۵۶۷۸۹';
export const fa = (s) => String(s).replace(/\d/g, (d) => FA[d]);
export const en = (s) =>
  String(s)
    .replace(/[۰-۹]/g, (d) => FA.indexOf(d))
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const safeColor = (c, fallback = '#2F6FDB') =>
  typeof c === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(c.trim()) ? c.trim() : fallback;

export const rid = () => Math.random().toString(36).slice(2, 10);
export const pad = (n) => String(n).padStart(2, '0');
export const clone = (o) => JSON.parse(JSON.stringify(o));

export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const P = (s) => {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
export const addD = (s, n) => {
  const d = P(s);
  d.setDate(d.getDate() + n);
  return iso(d);
};
export const dow = (s) => P(s).getDay();
export const today = () => iso(new Date());

export const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند'];
export const WD = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه'];
export const WDS = ['ی', 'د', 'س', 'چ', 'پ', 'ج', 'ش'];

let JF = null;
try {
  JF = new Intl.DateTimeFormat('en-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric' });
} catch {}

export const GF = new Intl.DateTimeFormat('fa-IR-u-ca-gregory', { day: 'numeric', month: 'long' });

const jcache = {};
export function jal(s) {
  if (jcache[s]) return jcache[s];
  let r;
  try {
    const p = JF.formatToParts(P(s));
    const g = (t) => parseInt(p.find((x) => x.type === t).value, 10);
    r = { y: g('year'), m: g('month'), d: g('day') };
  } catch {
    const d = P(s);
    r = { y: d.getFullYear(), m: d.getMonth() + 1, d: d.getDate() };
  }
  return (jcache[s] = r);
}

export const jlabel = (s) => {
  if (!s) return 'انتخاب تاریخ';
  const j = jal(s);
  return `${fa(j.d)} ${MONTHS[j.m - 1]}`;
};

export const jfull = (s) => {
  if (!s) return 'انتخاب تاریخ';
  const j = jal(s);
  return `${fa(j.d)} ${MONTHS[j.m - 1]} ${fa(j.y)}`;
};

export const toMin = (t) => {
  if (!t) return null;
  const [h, m] = String(t).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

export const minToTime = (m) => {
  const norm = ((m % 1440) + 1440) % 1440;
  return `${pad(Math.floor(norm / 60))}:${pad(norm % 60)}`;
};

export const fmtT = (t) => (t ? fa(t) : '');

export const fmtRange = (start, end) =>
  start ? `<span class="ltr num">${fmtT(start)}${end ? '–' + fmtT(end) : ''}</span>` : '';

export const fmtMin = (m) => {
  m = Math.round(m || 0);
  if (m < 60) return fa(m) + ' دقیقه';
  const h = Math.floor(m / 60);
  const r = m % 60;
  return fa(h) + ' ساعت' + (r ? ' و ' + fa(r) + ' دقیقه' : '');
};

/** DST-safe minute addition from a local YYYY-MM-DD and HH:MM */
export function addMin(d, t, m) {
  const x = P(d);
  const [hh, mm] = String(t || '00:00').split(':').map(Number);
  x.setHours(hh || 0, (mm || 0) + m, 0, 0);
  return [iso(x), `${pad(x.getHours())}:${pad(x.getMinutes())}`];
}

export function nextDow(from, w) {
  let d = from;
  for (let i = 0; i < 7; i++) {
    if (dow(d) === w) return d;
    d = addD(d, 1);
  }
  return from;
}

export const bkey = (s) => {
  const diff = (dow(s) - 6 + 7) % 7;
  return 'w-' + addD(s, -diff);
};

export const wstart = (s, weekStart = 6) => {
  const diff = (dow(s) - weekStart + 7) % 7;
  return addD(s, -diff);
};

export const weekDates = (s, weekStart = 6) => {
  const a = wstart(s, weekStart);
  return [0, 1, 2, 3, 4, 5, 6].map((i) => addD(a, i));
};

export function monthCells(s, weekStart = 6) {
  let f = s;
  while (jal(f).d !== 1) f = addD(f, -1);
  const m = jal(f).m;
  let l = f;
  while (jal(addD(l, 1)).m === m) l = addD(l, 1);
  const start = wstart(f, weekStart);
  const cells = [];
  let c = start;
  while (true) {
    cells.push(c);
    if (c >= l && cells.length % 7 === 0) break;
    c = addD(c, 1);
  }
  return { f, l, m, cells };
}

export const daysTo = (d) => Math.round((P(d) - P(today())) / 86400000);
export const dueLabel = (n) => (n < 0 ? fa(-n) + ' روز گذشته' : n === 0 ? 'امروز' : n === 1 ? 'فردا' : fa(n) + ' روز دیگر');
export const dueCls = (n) => (n < 0 ? 'muted' : n <= 3 ? 'hi' : n <= 7 ? 'warn' : '');

export const fmtAt = (ms) => {
  const d = new Date(ms);
  const di = iso(d);
  return `${WD[d.getDay()]} ${jlabel(di)}، ساعت ${fa(pad(d.getHours()) + ':' + pad(d.getMinutes()))}`;
};

export const getLocalTimeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Tehran';
  } catch {
    return 'Asia/Tehran';
  }
};
