import { scheduleServerReminder } from './web-push.js';
import { $, addD, addMin, esc, fa, fmtAt, fmtT, iso, P, pad, rid, today, toMin } from '../core/date.js';
import { catOf, itemsOn, S } from '../core/state.js';
import { flush, lsGet, lsSet, markDirty } from '../core/storage.js';
import { I } from '../ui/icons.js';
import { beep } from './pomodoro.js';

export const isIOS =
  /iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export const isMobile = isIOS || /Android/i.test(navigator.userAgent);
export const isStandalone = () =>
  (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
export const notifState = () => (!('Notification' in window) ? 'unsupported' : Notification.permission);

let hooks = { render: () => {}, toast: () => {} };
export function setReminderHooks(h) {
  hooks = { ...hooks, ...h };
}

export const remLabel = (m) =>
  m === 0 ? 'سر وقت' : m >= 60 && m % 60 === 0 ? (m === 60 ? 'یک ساعت قبل' : fa(m / 60) + ' ساعت قبل') : fa(m) + ' دقیقه قبل';
export const remMin = (x) => (x.rem === -1 ? null : x.rem != null ? x.rem : S.settings.remind.before);

export function remChip(t) {
  if (!t.start || t.done || !S.settings.remind.on) return '';
  const m = remMin(t);
  if (m == null) return '';
  return `<span class="chip num" title="یادآور">${I.bell.replace('class="i"', 'class="i" style="width:13px;height:13px"')}${remLabel(m)}</span>`;
}

export const remFired = lsGet('remFired') || {};
export const remSnz = lsGet('remSnz') || {};
export let remQ = [];
export let remCur = null;

export async function sysNotify(title, body, tag, url = './') {
  try {
    if (notifState() !== 'granted') return false;
    const opt = {
      body,
      tag: tag || 'planner',
      icon: 'icons/icon-192.png',
      badge: 'icons/badge-96.png',
      dir: 'rtl',
      lang: 'fa',
      renotify: true,
      vibrate: [200, 100, 200],
      data: { url }
    };
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg) {
        await reg.showNotification(title, opt);
        return true;
      }
    }
    new Notification(title, opt);
    return true;
  } catch {
    return false;
  }
}

/** Must be invoked directly inside a user gesture handler (click/submit) for iOS Safari compatibility */
export async function askNotif() {
  if (!('Notification' in window)) {
    hooks.toast(isIOS ? 'در آیفون اول برنامه را به صفحه‌ی اصلی اضافه کن؛ بعد اعلان فعال می‌شود.' : 'این مرورگر اعلان را پشتیبانی نمی‌کند.');
    return 'unsupported';
  }
  let r;
  try {
    r = await Notification.requestPermission();
  } catch {
    r = Notification.permission;
  }
  hooks.toast(
    r === 'granted'
      ? 'اعلان‌ها فعال شد'
      : r === 'denied'
        ? 'اعلان رد شد؛ از تنظیمات مرورگر یا گوشی می‌شود دوباره فعالش کرد.'
        : 'اجازه داده نشد'
  );
  return r;
}

export function remCheck() {
  const st = S.settings.remind;
  if (!st || !st.on) return;
  const d = today();
  const n = new Date();
  const nm = n.getHours() * 60 + n.getMinutes();
  for (const k in remFired) if (!k.startsWith(d)) delete remFired[k];
  for (const k in remSnz) if (!k.startsWith(d)) delete remSnz[k];
  for (const x of itemsOn(d)) {
    if (x.done || !x.start) continue;
    const m = remMin(x);
    if (m == null) continue;
    const s0 = toMin(x.start);
    const key = `${d}|${x.id}|${x.start}|${m}`;
    const due = remSnz[key] != null ? remSnz[key] : s0 - m;
    if (nm >= due && nm < s0 + 30 && !remFired[key] && !remQ.some((q) => q.key === key) && !(remCur && remCur.key === key)) {
      remFired[key] = 1;
      remQ.push({ key, id: x.id, date: d, title: x.title, start: x.start, cat: x.cat, kind: x.kind });
    }
  }
  lsSet('remFired', remFired);
  showRem();
}

export function showRem() {
  const el = $('#remind');
  if (!el || remCur) return;
  remCur = remQ.shift() || null;
  if (!remCur) {
    el.hidden = true;
    return;
  }
  const n = new Date();
  const nm = n.getHours() * 60 + n.getMinutes();
  const left = toMin(remCur.start) - nm;
  const c = catOf(remCur.cat);
  el.innerHTML = `<div class="rt">${I.bell}<div style="min-width:0"><b>${esc(remCur.title)}</b><span class="muted num"><i class="dot" style="background:${
    remCur.kind === 'p' ? 'var(--accent)' : c.color
  }"></i> ${remCur.kind === 'p' ? 'یادآور' : esc(c.name)}، ساعت ${fmtT(remCur.start)}، ${
    left > 0 ? fa(left) + ' دقیقه دیگر' : left === 0 ? 'همین الان' : 'شروع شده'
  }</span></div></div>
    <div class="rb"><button class="btn pri sm" data-act="remFocus">${I.play}شروع تمرکز</button><button class="btn sm" data-act="remDone">انجام شد</button><button class="btn sm" data-act="remSnooze">۱۰ دقیقه بعد</button><button class="btn sm ghost" data-act="remClose">بستن</button></div>`;
  el.hidden = false;
  if (S.settings.remind.sound) beep(true);
  if (document.hidden && remCur.kind !== 'p') {
    sysNotify('⏰ ' + remCur.title, (left > 0 ? fa(left) + ' دقیقه دیگر' : 'همین الان') + '، ساعت ' + fmtT(remCur.start), 'r-' + remCur.key);
  }
}

export function remHide() {
  remCur = null;
  const el = $('#remind');
  if (el) el.hidden = true;
  showRem();
}

/** Stored in separate S.D.reminders doc so firing a reminder NEVER dirties S.settings */
export const pushAll = () => (S.D.reminders && S.D.reminders.items ? S.D.reminders.items : (S.D.reminders = { items: {} }).items);

export const pushActive = () => {
  const n = Date.now();
  return Object.entries(pushAll())
    .filter(([, p]) => p && !p.fired && p.at > n)
    .map(([k, p]) => ({ tid: k, ...p }))
    .sort((a, b) => a.at - b.at);
};

export function pushChip(t) {
  const a = pushActive().find((x) => x.taskId === t.id);
  if (!a) return '';
  const d = new Date(a.at);
  return `<span class="chip num" title="یادآور">${I.phone.replace('class="i"', 'class="i" style="width:13px;height:13px"')}${fa(pad(d.getHours()) + ':' + pad(d.getMinutes()))}</span>`;
}

export let pushF = { text: '', date: '', time: '', taskId: '', tdate: '', err: '', busy: false };

export function openPush(pre) {
  const now = new Date();
  let d = iso(now);
  let tm = pad((now.getHours() + 1) % 24) + ':00';
  if (now.getHours() === 23) d = addD(d, 1);
  pushF = { text: '', date: d, time: tm, taskId: '', tdate: '', err: '', busy: false };
  if (pre) {
    pushF.text = pre.title + (pre.start ? ' — ساعت ' + fa(pre.start) : '');
    pushF.taskId = pre.kind === 't' ? pre.id : '';
    pushF.tdate = pre.date;
    if (pre.start) {
      const [ad, at] = addMin(pre.date, pre.start, -10);
      const dt = P(ad);
      const [hh, mm] = at.split(':').map(Number);
      dt.setHours(hh, mm, 0, 0);
      if (dt > now) {
        pushF.date = ad;
        pushF.time = at;
      }
    } else if (pre.date > iso(now)) {
      pushF.date = pre.date;
      pushF.time = '09:00';
    }
  }
  drawPush();
  $('#pushDlg').showModal();
  setTimeout(() => {
    const e = $('#p-text');
    e && e.focus();
  }, 30);
}

export function drawPush() {
  const act = pushActive();
  const ns = notifState();
  $('#pushDlg').innerHTML = `<form class="dlg" id="pform"><header><h2>یادآور</h2><button type="button" class="iconbtn" data-act="pushClose" aria-label="بستن">${I.x}</button></header>
    <div class="body">
      ${
        ns !== 'granted'
          ? `<div class="nbox"><p>${
              ns === 'denied'
                ? 'اعلان‌ها برای این برنامه خاموش است. از تنظیمات گوشی یا مرورگر روشنش کن.'
                : ns === 'unsupported'
                  ? isIOS
                    ? 'در آیفون اعلان فقط پس از افزودن برنامه به صفحه‌ی اصلی کار می‌کند (iOS ۱۶٫۴ به بالا).'
                    : 'این مرورگر اعلان سیستمی ندارد؛ یادآور داخل برنامه نشان داده می‌شود.'
                  : 'برای نمایش اعلان سیستمی، روی دکمه زیر بزن و اجازه بده.'
            }</p>${ns === 'default' ? `<button type="button" class="btn sm pri" data-act="notifPerm">${I.bell}فعال کردن اعلان</button>` : ''}</div>`
          : ''
      }
      <label class="fld"><span>متن یادآور</span><input id="p-text" maxlength="140" value="${esc(pushF.text)}" placeholder="مثلاً: کلاس آناتومی، کلاس ۲۰۴" required></label>
      <div class="row2"><label class="fld"><span>تاریخ</span><input type="date" id="p-date" value="${pushF.date}" required></label><label class="fld"><span>ساعت</span><input type="time" id="p-time" value="${pushF.time}" required></label></div>
      <div class="seg">${[
        [10, '۱۰ دقیقه بعد'],
        [30, 'نیم ساعت بعد'],
        [60, 'یک ساعت بعد'],
        [180, 'سه ساعت بعد']
      ]
        .map(([m, l]) => `<button type="button" data-act="pushQuick" data-m="${m}">${l}</button>`)
        .join('')}</div>
      <p class="muted" style="margin:0;font-size:.85em">اعلان وقتی می‌آید که برنامه باز یا در پس‌زمینه باشد. برای یادآوری مطمئن حتی با برنامه بسته، «افزودن به تقویم گوشی» را هم بزن.</p>
      ${pushF.err ? `<p class="perr" role="alert">${esc(pushF.err)}</p>` : ''}
      <div class="fld"><span>یادآورهای فعال (${fa(act.length)})</span>
        ${
          act.length
            ? `<div class="plist">${act
                .map(
                  (a) =>
                    `<div class="prow">${I.phone}<div><b>${esc(a.text)}</b><small class="num">${fmtAt(a.at)}</small></div><button type="button" class="btn sm" data-act="icsPush" data-tid="${a.tid}" title="افزودن به تقویم">${I.cal}</button><button type="button" class="btn sm danger" data-act="pushCancel" data-tid="${a.tid}">لغو</button></div>`
                )
                .join('')}</div>`
            : '<div class="muted">یادآور فعالی نداری.</div>'
        }
      </div>
    </div>
    <footer><button type="button" class="btn" data-act="icsForm">${I.cal}افزودن به تقویم گوشی</button><span class="grow"></span><button type="button" class="btn ghost" data-act="pushClose">بستن</button><button type="submit" class="btn pri">ثبت یادآور</button></footer></form>`;
}

export function readPush() {
  pushF.text = $('#p-text').value;
  pushF.date = $('#p-date').value;
  pushF.time = $('#p-time').value;
}

export function pushFormValue() {
  readPush();
  const text = pushF.text.replace(/\s+/g, ' ').trim();
  if (!text) {
    pushF.err = 'متن یادآور را بنویس.';
    drawPush();
    return null;
  }
  if (!pushF.date || !pushF.time) {
    pushF.err = 'تاریخ و ساعت را مشخص کن.';
    drawPush();
    return null;
  }
  const [h, mi] = pushF.time.split(':').map(Number);
  const at = P(pushF.date);
  at.setHours(h, mi, 0, 0);
  return { text, at: at.getTime() };
}

export async function savePush() {
  const v = pushFormValue();
  if (!v) return;
  if (v.at <= Date.now()) {
    pushF.err = 'این زمان گذشته است؛ زمانی بعد از الان انتخاب کن.';
    drawPush();
    return;
  }
  // Request permission directly inside user submit gesture (safe on iOS Safari!)
  if (notifState() === 'default') {
    askNotif().catch(() => {});
  }
  const id = 'p' + rid();
  pushAll()[id] = { at: v.at, text: v.text, taskId: pushF.taskId || '', date: pushF.tdate || '' };
  markDirty('reminders');
  flush();
  $('#pushDlg').close();
  hooks.toast('یادآور برای ' + fmtAt(v.at) + ' ثبت شد');
  hooks.render();
  schedPush();
}

export function cancelPush(tid) {
  delete pushAll()[tid];
  markDirty('reminders');
  drawPush();
  hooks.toast('یادآور لغو شد');
  hooks.render();
  schedPush();
}

let pushT = null;
export function schedPush() {
  clearTimeout(pushT);
  const n = Date.now();
  const all = pushAll();
  let next = Infinity;
  for (const [id, p] of Object.entries(all)) {
    if (!p || p.fired) continue;
    if (p.at <= n) {
      p.fired = 1;
      markDirty('reminders');
      const late = n - p.at > 120000;
      if (n - p.at < 12 * 3600000) {
        sysNotify('⏰ ' + p.text, late ? 'یادآوری که از ' + fmtAt(p.at) + ' مانده بود' : 'یادآور برنامه‌ریز', 'p-' + id);
        const d = new Date(p.at);
        remQ.push({
          key: 'p|' + id,
          id: p.taskId || '',
          date: p.date || iso(d),
          title: p.text,
          start: pad(d.getHours()) + ':' + pad(d.getMinutes()),
          cat: 'none',
          kind: 'p'
        });
        showRem();
      }
    } else {
      next = Math.min(next, p.at);
    }
  }
  for (const [id, p] of Object.entries(all)) {
    if (p && p.fired && p.at < n - 30 * 86400000) {
      delete all[id];
      markDirty('reminders');
    }
  }
  if (next < Infinity) pushT = setTimeout(schedPush, Math.min(next - n + 200, 60000));
}

export function initReminders() {
  remCheck();
  setTimeout(remCheck, 1500);
  setInterval(remCheck, 20000);
  setInterval(schedPush, 30000);
}
