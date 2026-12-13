import { addD, en, esc, fa, fmtMin, fmtRange, jlabel, nextDow, pad, today, WD } from './date.js';
import { catOf, ENERGY, S } from './state.js';

const DAY_ALIASES = [
  ['یکشنبه', 0],
  ['دوشنبه', 1],
  ['سه‌شنبه', 2],
  ['سهشنبه', 2],
  ['چهارشنبه', 3],
  ['پنجشنبه', 4],
  ['پنج‌شنبه', 4],
  ['جمعه', 5],
  ['شنبه', 6]
];

/**
 * Todoist-style Persian NLP Quick Capture parser:
 * - Time: ۱۴:۰۰ or ۹:۰۰-۱۱:۰۰
 * - Duration: +۴۵د or +۲س
 * - Category: #درس
 * - Energy: #سبک, #متوسط, #سنگین
 * - Priority: !
 * - URL: https://...
 * - Date: @امروز, @فردا, @پس‌فردا, @شنبه..@جمعه, or @صندوق / @اینباکس
 */
export function parseQuick(txt, baseDate) {
  let s = en(txt).trim();
  let d = baseDate;
  let toInbox = false;
  const o = {};

  // Extract http(s) URL first before normalizing
  const urlM = s.match(/https?:\/\/\S+/i);
  if (urlM) {
    o.url = urlM[0];
    s = s.replace(urlM[0], ' ');
  }

  // Priority !
  if (/(^|\s)!+(\s|$)/.test(s)) {
    o.prio = 2;
    s = s.replace(/(^|\s)!+(?=\s|$)/g, ' ');
  }

  // Time or time range HH:MM or HH:MM-HH:MM
  const tm = s.match(/(\d{1,2}):(\d{2})(?:\s*[-–]\s*(\d{1,2}):(\d{2}))?/);
  if (tm) {
    const h1 = Math.min(23, +tm[1]);
    const m1 = Math.min(59, +tm[2]);
    o.start = `${pad(h1)}:${pad(m1)}`;
    if (tm[3]) {
      const h2 = Math.min(23, +tm[3]);
      const m2 = Math.min(59, +tm[4]);
      o.end = `${pad(h2)}:${pad(m2)}`;
    }
    s = s.replace(tm[0], ' ');
  }

  // Estimated duration: +45د or +2س or +30m or +1.5h
  const dur = s.match(/(?:^|\s)\+(\d+(?:\.\d+)?)\s*(دقیقه|د|ساعت|س|m|h)(?=\s|$)/i);
  if (dur) {
    const num = parseFloat(dur[1]);
    const unit = dur[2].toLowerCase();
    o.est = Math.round(unit === 'س' || unit === 'ساعت' || unit === 'h' ? num * 60 : num);
    s = s.replace(dur[0], ' ');
  }

  // Energy tags: #سبک, #متوسط, #سنگین
  if (/#سنگین(?=\s|$)/.test(s)) {
    o.energy = 'high';
    s = s.replace(/#سنگین(?=\s|$)/g, ' ');
  } else if (/#متوسط(?=\s|$)/.test(s)) {
    o.energy = 'mid';
    s = s.replace(/#متوسط(?=\s|$)/g, ' ');
  } else if (/#سبک(?=\s|$)/.test(s)) {
    o.energy = 'low';
    s = s.replace(/#سبک(?=\s|$)/g, ' ');
  }

  // Category #name
  const catM = s.match(/#(\S+)/);
  if (catM) {
    const cat = S.settings.cats.find((x) => x.name === catM[1]) || S.settings.cats.find((x) => x.name.startsWith(catM[1]));
    if (cat) {
      o.cat = cat.id;
      s = s.replace(catM[0], ' ');
    }
  }

  // Inbox routing @صندوق or @اینباکس
  if (/@(صندوق|اینباکس)(?=\s|$)/.test(s)) {
    toInbox = true;
    s = s.replace(/@(صندوق|اینباکس)(?=\s|$)/g, ' ');
  } else if (/@امروز/.test(s)) {
    d = today();
    s = s.replace(/@امروز/g, ' ');
  } else if (/@پس[‌ ]?فردا/.test(s)) {
    d = addD(today(), 2);
    s = s.replace(/@پس[‌ ]?فردا/g, ' ');
  } else if (/@فردا/.test(s)) {
    d = addD(today(), 1);
    s = s.replace(/@فردا/g, ' ');
  } else {
    for (const [name, w] of DAY_ALIASES) {
      const rx = new RegExp(`@${name}(?=\\s|$)`);
      if (rx.test(s)) {
        d = nextDow(addD(today(), 1), w);
        s = s.replace(rx, ' ');
        break;
      }
    }
  }

  o.title = s.replace(/\s+/g, ' ').trim();
  return { d, o, toInbox };
}

export function renderQuickPreview(txt, baseDate) {
  if (!txt || !txt.trim()) return '';
  const { d, o, toInbox } = parseQuick(txt, baseDate);
  const chips = [];
  if (toInbox) chips.push('<span class="tag">صندوق ورودی</span>');
  else if (d !== baseDate) chips.push(`<span class="tag">${WD[new Date(d + 'T12:00:00').getDay()]} ${jlabel(d)}</span>`);
  if (o.start) chips.push(`<span class="tag">${fmtRange(o.start, o.end)}</span>`);
  if (o.est) chips.push(`<span class="tag num">تخمین: ${fmtMin(o.est)}</span>`);
  if (o.cat) {
    const c = catOf(o.cat);
    chips.push(`<span class="tag"><i class="dot" style="background:${c.color}"></i> ${esc(c.name)}</span>`);
  }
  if (o.energy && ENERGY[o.energy]) {
    const [lbl, col] = ENERGY[o.energy];
    chips.push(`<span class="tag"><i class="dot" style="background:${col}"></i> انرژی: ${lbl}</span>`);
  }
  if (o.url) chips.push('<span class="tag">لینک دارد</span>');
  if (o.prio === 2) chips.push('<span class="tag hi">مهم</span>');
  return chips.length ? `<div class="qprev">${chips.join('')}</div>` : '';
}
