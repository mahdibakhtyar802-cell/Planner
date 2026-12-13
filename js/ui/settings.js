import { $, bkey, esc, fa, rid, safeColor, today } from '../core/date.js';
import { ACCENTS, APP_VERSION, B, DOCS, defaults, merge, normB, normDoc, S, sanitizeSettings } from '../core/state.js';
import { lsDel, lsGet, lsKeys, lsSet, markDirty, setSettingsSaved } from '../core/storage.js';
import { SY, syncResetRemote, syncTab } from '../core/sync.js';
import { I } from './icons.js';
import { askNotif, isIOS, isStandalone, notifState } from '../features/reminders.js';
import { exportICS, icsGroups, icsSel, parseICS, saveFile } from '../features/ics-export.js';
import { getVapidKey, isWebPushSupported, subscribeWebPush, unsubscribeWebPush } from '../features/web-push.js';

let stab = 'general';
export const getStab = () => stab;
export function setStab(t) {
  stab = t;
}

export const INST = { ev: null, swReg: null, swWaiting: null };

export const canInstall = () => !isStandalone() && (!!INST.ev || isIOS);

export async function doInstall(toast) {
  if (INST.ev) {
    INST.ev.prompt();
    const res = await INST.ev.userChoice;
    if (res && res.outcome === 'accepted') {
      INST.ev = null;
      toast('در حال نصب روی دستگاه...');
    }
    return;
  }
  if (isIOS) {
    openInfo(
      'نصب روی آیفون و آیپد',
      `<p>در سافاری (Safari) دکمه <b>اشتراک‌گذاری (Share)</b> پایین صفحه را بزن، سپس گزینه <b>Add to Home Screen</b> را انتخاب کن.</p>
       <p class="muted">بعد از نصب، برنامه تمام‌صفحه و آفلاین اجرا می‌شود و اعلان‌های iOS هم فعال خواهند شد.</p>`
    );
    return;
  }
  toast('از منوی مرورگر گزینه «Install app» یا «افزودن به صفحه اصلی» را انتخاب کن');
}

export function openInfo(title, html) {
  const dlg = $('#infoDlg');
  if (!dlg) return;
  dlg.innerHTML = `<div class="dlg-body">
    <div class="dlg-h"><h3>${esc(title)}</h3><button class="iconbtn" data-act="infoClose" aria-label="بستن">${I.x}</button></div>
    <div class="info-body">${html}</div>
    <div class="dlg-f"><button class="btn pri" data-act="infoClose">باشه</button></div>
  </div>`;
  if (!dlg.open) dlg.showModal();
}

export function openSettings(tab = 'general') {
  stab = tab;
  drawSettings();
  const dlg = $('#setDlg');
  if (dlg && !dlg.open) dlg.showModal();
}

function generalTab() {
  const st = S.settings;
  return `<div class="set-sec">
    <h4>ظاهر و تم</h4>
    <div class="seg">
      ${[
        ['system', 'خودکار'],
        ['light', 'روشن'],
        ['dark', 'تیره']
      ]
        .map(([k, l]) => `<button type="button" class="${st.theme === k || (k === 'system' && st.theme === 'auto') ? 'on' : ''}" data-act="setTheme" data-v="${k}">${l}</button>`)
        .join('')}
    </div>
    <h4 style="margin-top:14px">رنگ اصلی</h4>
    <div class="swatches">
      ${Object.entries(ACCENTS)
        .map(
          ([k, [c]]) =>
            `<button type="button" class="sw ${st.accent === k ? 'on' : ''}" style="background:${c}" data-act="setAccent" data-v="${k}" aria-label="${k}"></button>`
        )
        .join('')}
    </div>
    <div class="row2" style="margin-top:14px">
      <div class="field">
        <label>شروع هفته</label>
        <div class="seg">
          <button type="button" class="${st.weekStart === 6 ? 'on' : ''}" data-act="setWs" data-v="6">شنبه</button>
          <button type="button" class="${st.weekStart === 0 ? 'on' : ''}" data-act="setWs" data-v="0">یکشنبه</button>
          <button type="button" class="${st.weekStart === 1 ? 'on' : ''}" data-act="setWs" data-v="1">دوشنبه</button>
        </div>
      </div>
      <div class="field">
        <label>سقف انرژی روزانه (دقیقه کار سنگین)</label>
        <input type="number" min="60" max="720" step="30" value="${st.energyBudget || 300}" data-energy-budget class="num">
      </div>
    </div>
    <h4 style="margin-top:14px">تایمر تمرکز (دقیقه)</h4>
    <div class="row3">
      <div class="field"><label>تمرکز</label><input type="number" min="5" max="120" value="${st.pomo.work}" data-pomo="work" class="num"></div>
      <div class="field"><label>استراحت</label><input type="number" min="1" max="30" value="${st.pomo.short}" data-pomo="short" class="num"></div>
      <div class="field"><label>بلند</label><input type="number" min="5" max="60" value="${st.pomo.long}" data-pomo="long" class="num"></div>
    </div>
    <label class="chkline" style="margin-top:8px">
      <input type="checkbox" data-pomo-sound ${st.pomo.sound ? 'checked' : ''}> صدای زنگ پایان پومودورو
    </label>
  </div>`;
}

function catsTab() {
  return `<div class="set-sec">
    <h4>دسته‌بندی کارها</h4>
    ${S.settings.cats
      .map(
        (c) => `<div class="setrow">
      <input type="color" value="${safeColor(c.color)}" data-cat-col="${esc(c.id)}" aria-label="رنگ دسته">
      <input value="${esc(c.name)}" data-cat-name="${esc(c.id)}" aria-label="نام دسته">
      <button type="button" class="iconbtn" data-act="catDel" data-id="${esc(c.id)}" aria-label="حذف">${I.trash}</button>
    </div>`
      )
      .join('')}
    <form class="qadd" data-form="catAdd" style="margin-top:10px">
      <input name="name" placeholder="نام دسته جدید..." required>
      <input type="color" name="color" value="#2F6FDB" style="width:42px;padding:2px">
      <button class="btn pri">افزودن</button>
    </form>
  </div>`;
}

function habitsTab() {
  return `<div class="set-sec">
    <h4>عادت‌های روزانه (تیک‌زدنی یا عددی)</h4>
    ${S.settings.habits
      .map(
        (h) => `<div class="setrow">
      <input value="${esc(h.name)}" data-hab-name="${esc(h.id)}" aria-label="نام عادت">
      <select data-hab-type="${esc(h.id)}" style="width:88px">
        <option value="check" ${h.type !== 'num' ? 'selected' : ''}>تیکی</option>
        <option value="num" ${h.type === 'num' ? 'selected' : ''}>عددی</option>
      </select>
      ${
        h.type === 'num'
          ? `<input type="number" min="1" max="500" value="${h.goalNum || 8}" data-hab-goal="${esc(h.id)}" style="width:62px" class="num" title="هدف روزانه">
             <input value="${esc(h.unit || '')}" data-hab-unit="${esc(h.id)}" style="width:68px" placeholder="واحد">`
          : ''
      }
      <button type="button" class="iconbtn" data-act="habDel" data-id="${esc(h.id)}" aria-label="حذف">${I.trash}</button>
    </div>`
      )
      .join('')}
    <form class="sform" data-form="habAdd" style="margin-top:10px">
      <div class="row3">
        <input name="name" placeholder="نام عادت (مثلاً: آب یا کتاب)..." required>
        <select name="type">
          <option value="check">تیکی (بله/خیر)</option>
          <option value="num">عددی (شمارنده)</option>
        </select>
        <input type="number" name="goalNum" min="1" max="500" value="8" placeholder="هدف" class="num">
      </div>
      <div class="row2" style="margin-top:6px">
        <input name="unit" placeholder="واحد (مثلاً: لیوان، صفحه - اختیاری)">
        <button class="btn pri">افزودن عادت</button>
      </div>
    </form>
  </div>`;
}

function templatesTab() {
  const tpls = S.settings.templates || [];
  return `<div class="set-sec">
    <h4>الگوهای آماده روز (Templates)</h4>
    <p class="muted" style="margin-top:0">الگوها را می‌توانی در نمای روزانه با یک کلیک روی تایم‌لاین اعمال کنی یا برنامه امروزت را به‌عنوان الگوی جدید ذخیره کنی.</p>
    ${
      tpls.length
        ? tpls
            .map(
              (tp) => `<div class="setrow">
          <span style="flex:1"><b>${esc(tp.name)}</b> <small class="muted num">(${fa((tp.blocks || []).length)} بلوک)</small></span>
          <button type="button" class="iconbtn" data-act="tplDel" data-id="${esc(tp.id)}" aria-label="حذف الگو">${I.trash}</button>
        </div>`
            )
            .join('')
        : '<div class="muted">هنوز الگویی نداری.</div>'
    }
  </div>`;
}

function routinesTab() {
  return `<div class="set-sec">
    <h4>روتین‌های تکراری هفتگی</h4>
    ${S.settings.routines
      .map(
        (r) => `<div class="setrow">
      <span style="flex:1"><b>${esc(r.title)}</b> <span class="muted num">${r.start ? fa(r.start) : ''}</span></span>
      <button type="button" class="iconbtn" data-act="rtDel" data-id="${esc(r.id)}" aria-label="حذف">${I.trash}</button>
    </div>`
      )
      .join('')}
    <form class="sform" data-form="rtAdd" style="margin-top:10px">
      <div class="row2">
        <input name="title" placeholder="عنوان روتین..." required>
        <input type="time" name="start" class="ltr">
      </div>
      <div class="row2" style="margin-top:6px">
        <select name="cat">${S.settings.cats.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')}</select>
        <button class="btn pri">افزودن (هر روز)</button>
      </div>
    </form>
  </div>`;
}

function remindTab() {
  const r = S.settings.remind;
  const ns = notifState();
  const hasVapid = !!getVapidKey();
  return `<div class="set-sec">
    <h4>تنظیمات یادآور</h4>
    <label class="chkline"><input type="checkbox" data-rem-on ${r.on ? 'checked' : ''}> فعال‌سازی یادآور کارهای زمان‌دار</label>
    <div class="field" style="margin-top:10px">
      <label>زمان پیش‌فرض یادآور قبل از شروع</label>
      <select data-rem-before>
        ${[0, 5, 10, 15, 30, 60]
          .map((m) => `<option value="${m}" ${r.before === m ? 'selected' : ''}>${m === 0 ? 'سر وقت' : fa(m) + ' دقیقه قبل'}</option>`)
          .join('')}
      </select>
    </div>
    <label class="chkline"><input type="checkbox" data-rem-sound ${r.sound ? 'checked' : ''}> پخش صدا هنگام یادآور</label>
    <div class="field" style="margin-top:12px">
      <label>اعلان مرورگر / دستگاه</label>
      <div class="row2" style="align-items:center">
        <span class="muted">${
          ns === 'granted' ? 'فعال است' : ns === 'denied' ? 'مسدود شده در تنظیمات مرورگر' : ns === 'unsupported' ? 'پشتیبانی نمی‌شود' : 'هنوز اجازه داده نشده'
        }</span>
        ${ns === 'default' ? `<button type="button" class="btn pri" data-act="notifPerm">فعال‌سازی اعلان</button>` : ''}
      </div>
    </div>
    <h4 style="margin-top:16px">اعلان پس‌زمینه موبایل (Web Push با Supabase)</h4>
    <p class="muted" style="margin-top:0">وقتی کلید <code>vapidPublicKey</code> را در <code>config.js</code> و Edge Function را در Supabase مستقر کنی، یادآورها حتی در حالت بسته بودن مرورگر روی گوشی زنگ می‌خورند.</p>
    ${
      isWebPushSupported()
        ? `<div class="row2">
            <button type="button" class="btn pri" data-act="wpSub" ${!hasVapid ? 'title="ابتدا vapidPublicKey را در config.js بگذار"' : ''}>فعال‌سازی Web Push</button>
            <button type="button" class="btn" data-act="wpUnsub">لغو اشتراک Push</button>
          </div>`
        : '<p class="muted">این مرورگر از Push API پشتیبانی نمی‌کند (روی آیفون ابتدا اپلیکیشن را Add to Home Screen کن).</p>'
    }
  </div>`;
}

function dataTab() {
  const g = icsGroups();
  return `<div class="set-sec">
    <h4>پشتیبان‌گیری و بازیابی (JSON)</h4>
    <div class="row2">
      <button type="button" class="btn pri" data-act="doExport">${I.down} دانلود پشتیبان</button>
      <label class="btn" style="justify-content:center;cursor:pointer">${I.up} بازیابی فایل<input type="file" accept=".json" id="impFile" hidden></label>
    </div>
    <h4 style="margin-top:16px">تقویم دوطرفه (.ics)</h4>
    <div class="chips" style="margin-bottom:8px">
      ${[
        ['classes', `کلاس‌ها (${fa(g.classes.length)})`],
        ['exams', `امتحانات (${fa(g.exams.length)})`],
        ['tasks', `کارها (${fa(g.tasks.length)})`],
        ['reminders', `یادآورها (${fa(g.reminders.length)})`]
      ]
        .map(
          ([k, l]) =>
            `<button type="button" class="chip ${icsSel[k] ? 'on' : ''}" data-act="icsToggle" data-k="${k}">${l}</button>`
        )
        .join('')}
    </div>
    <div class="row2">
      <button type="button" class="btn" data-act="icsExport">${I.cal} خروجی فایل ICS</button>
      <label class="btn pri" style="justify-content:center;cursor:pointer">${I.up} ورود فایل تقویم (.ics)<input type="file" accept=".ics,text/calendar" id="impIcs" hidden></label>
    </div>
    <h4 style="margin-top:16px;color:var(--hi)">بازنشانی کامل</h4>
    <p class="muted">تمام داده‌های محلی پاک می‌شوند و برنامه با تنظیمات پیش‌فرض شروع می‌شود.</p>
    <button type="button" class="btn danger" data-act="resetAll">${I.trash} پاک کردن همه داده‌ها</button>
  </div>`;
}

function pwaTab() {
  return `<div class="set-sec">
    <h4>وضعیت اپلیکیشن (PWA)</h4>
    <p class="muted">نسخه: <b class="num">${fa(APP_VERSION)}</b> · حالت اجرا: <b>${isStandalone() ? 'اپلیکیشن نصب‌شده' : 'مرورگر وب'}</b></p>
    ${
      canInstall()
        ? `<button type="button" class="btn pri" data-act="install">نصب روی دستگاه</button>`
        : `<p class="muted">${isStandalone() ? 'برنامه روی دستگاه نصب شده است.' : 'برای نصب، از منوی مرورگر گزینه Install App را انتخاب کن.'}</p>`
    }
    <h4 style="margin-top:14px">میانبرهای کیبورد (دسکتاپ)</h4>
    <ul class="muted" style="padding-inline-start:18px;line-height:1.8">
      <li><kbd>N</kbd> یا <kbd>د</kbd> : ثبت سریع کار جدید</li>
      <li><kbd>T</kbd> یا <kbd>ف</kbd> : رفتن به امروز</li>
      <li><kbd>1</kbd> تا <kbd>6</kbd> : جابه‌جایی بین نماها (از جمله صندوق ورودی)</li>
      <li><kbd>←</kbd> و <kbd>→</kbd> : روز یا هفته قبل و بعد</li>
    </ul>
  </div>`;
}

export function drawSettings() {
  const dlg = $('#setDlg');
  if (!dlg) return;
  const tabs = [
    ['general', 'عمومی'],
    ['cats', 'دسته‌ها'],
    ['habits', 'عادت‌ها'],
    ['templates', 'الگوها'],
    ['routines', 'روتین‌ها'],
    ['remind', 'یادآور'],
    ['sync', 'همگام‌سازی'],
    ['data', 'پشتیبان'],
    ['pwa', 'اپلیکیشن']
  ];
  let body = '';
  if (stab === 'general') body = generalTab();
  else if (stab === 'cats') body = catsTab();
  else if (stab === 'habits') body = habitsTab();
  else if (stab === 'templates') body = templatesTab();
  else if (stab === 'routines') body = routinesTab();
  else if (stab === 'remind') body = remindTab();
  else if (stab === 'sync') body = syncTab();
  else if (stab === 'data') body = dataTab();
  else if (stab === 'pwa') body = pwaTab();

  dlg.innerHTML = `<div class="dlg-body">
    <div class="dlg-h"><h3>تنظیمات</h3><button type="button" class="iconbtn" data-act="setClose" aria-label="بستن">${I.x}</button></div>
    <div class="stabs">
      ${tabs.map(([k, l]) => `<button type="button" class="${stab === k ? 'on' : ''}" data-act="setTab" data-t="${k}">${l}</button>`).join('')}
    </div>
    <div class="set-body">${body}</div>
  </div>`;
}

export async function doExport(toast) {
  const dump = {
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    settings: S.settings,
    docs: {},
    weeks: {}
  };
  DOCS.forEach((k) => {
    dump.docs[k] = S.D[k];
  });
  lsKeys().forEach((k) => {
    if (/^w-\d{4}-\d{2}-\d{2}$/.test(k)) {
      const v = lsGet(k);
      if (v) dump.weeks[k] = v;
    }
  });
  await saveFile(`planner-backup-${today()}.json`, JSON.stringify(dump, null, 2), 'application/json');
  toast('فایل پشتیبان دانلود شد');
}

export async function doImport(file, { applyLook, render, toast }) {
  try {
    const txt = await file.text();
    const data = JSON.parse(txt);
    if (!data || typeof data !== 'object') throw new Error('bad');
    if (data.settings) {
      S.settings = sanitizeSettings(merge(defaults(), data.settings));
      if (S.settings.push && typeof S.settings.push === 'object' && Object.keys(S.settings.push).length) {
        S.D.reminders.items = Object.assign({}, S.D.reminders.items, S.settings.push);
        delete S.settings.push;
        markDirty('reminders');
      }
      S.settings.updatedAt = Date.now();
      setSettingsSaved(true);
      markDirty('settings');
    }
    if (data.docs && typeof data.docs === 'object') {
      DOCS.forEach((k) => {
        if (data.docs[k]) {
          S.D[k] = normDoc(k, data.docs[k]);
          markDirty(k);
        }
      });
    }
    if (data.weeks && typeof data.weeks === 'object') {
      Object.entries(data.weeks).forEach(([k, v]) => {
        if (/^w-\d{4}-\d{2}-\d{2}$/.test(k) && v) {
          S.B[k] = normB(v);
          lsSet(k, S.B[k]);
          markDirty(k);
        }
      });
    }
    applyLook();
    render();
    drawSettings();
    toast('پشتیبان با موفقیت بازیابی شد');
  } catch {
    toast('فایل پشتیبان معتبر نیست');
  }
}

export async function doImportICS(file, { render, toast }) {
  try {
    const txt = await file.text();
    const evs = parseICS(txt);
    if (!evs.length) {
      toast('رویدادی در فایل ICS پیدا نشد');
      return;
    }
    const touched = new Set();
    let added = 0;
    evs.forEach((ev) => {
      const b = B(ev.date);
      const dup = b.tasks.some((t) => t.date === ev.date && t.title === ev.title && t.start === ev.start);
      if (dup) return;
      b.tasks.push({
        id: rid(),
        title: ev.title,
        date: ev.date,
        start: ev.start,
        end: ev.end,
        est: 0,
        cat: (S.settings.cats[0] && S.settings.cats[0].id) || 'study',
        prio: 1,
        energy: 'mid',
        url: ev.url || '',
        done: false,
        notes: ev.notes || '',
        subs: [],
        created: Date.now(),
        updatedAt: Date.now()
      });
      touched.add(bkey(ev.date));
      added++;
    });
    touched.forEach((k) => markDirty(k));
    render();
    toast(`${fa(added)} رویداد از فایل تقویم وارد شد`);
  } catch {
    toast('خطا در خواندن فایل ICS');
  }
}

export async function resetAll({ applyLook, render, toast }) {
  if (!confirm('همه داده‌های محلی پاک شوند؟ (اگر همگام‌سازی فعاله، داده‌های ابری هم ریست می‌شن)')) return;
  if (SY.user) {
    try {
      await syncResetRemote();
    } catch {}
  }
  lsKeys().forEach((k) => lsDel(k));
  S.settings = defaults();
  S.B = {};
  DOCS.forEach((k) => {
    S.D[k] = normDoc(k, {});
  });
  setSettingsSaved(false);
  applyLook();
  render();
  drawSettings();
  toast('همه داده‌ها پاک شدند');
}

export async function handleSettingsAction(act, el, { applyLook, render, toast }) {
  if (act === 'setClose') {
    const dlg = $('#setDlg');
    if (dlg && dlg.open) dlg.close();
    return true;
  }
  if (act === 'infoClose') {
    const dlg = $('#infoDlg');
    if (dlg && dlg.open) dlg.close();
    return true;
  }
  if (act === 'setTab') {
    stab = el.dataset.t || 'general';
    drawSettings();
    return true;
  }
  if (act === 'setTheme') {
    S.settings.theme = el.dataset.v;
    S.settings.updatedAt = Date.now();
    markDirty('settings');
    applyLook();
    drawSettings();
    return true;
  }
  if (act === 'setAccent') {
    S.settings.accent = el.dataset.v;
    S.settings.updatedAt = Date.now();
    markDirty('settings');
    applyLook();
    drawSettings();
    return true;
  }
  if (act === 'setWs') {
    S.settings.weekStart = +el.dataset.v;
    S.settings.updatedAt = Date.now();
    markDirty('settings');
    render();
    drawSettings();
    return true;
  }
  if (act === 'catDel') {
    if (S.settings.cats.length <= 1) {
      toast('حداقل یک دسته باید بماند');
      return true;
    }
    S.settings.cats = S.settings.cats.filter((c) => c.id !== el.dataset.id);
    S.settings.updatedAt = Date.now();
    markDirty('settings');
    render();
    drawSettings();
    return true;
  }
  if (act === 'habDel') {
    S.settings.habits = S.settings.habits.filter((h) => h.id !== el.dataset.id);
    S.settings.updatedAt = Date.now();
    markDirty('settings');
    render();
    drawSettings();
    return true;
  }
  if (act === 'tplDel') {
    S.settings.templates = (S.settings.templates || []).filter((tp) => tp.id !== el.dataset.id);
    S.settings.updatedAt = Date.now();
    markDirty('settings');
    render();
    drawSettings();
    return true;
  }
  if (act === 'rtDel') {
    S.settings.routines = S.settings.routines.filter((r) => r.id !== el.dataset.id);
    S.settings.updatedAt = Date.now();
    markDirty('settings');
    render();
    drawSettings();
    return true;
  }
  if (act === 'notifPerm') {
    await askNotif();
    drawSettings();
    return true;
  }
  if (act === 'wpSub') {
    await subscribeWebPush(toast);
    return true;
  }
  if (act === 'wpUnsub') {
    await unsubscribeWebPush(toast);
    return true;
  }
  if (act === 'doExport') {
    await doExport(toast);
    return true;
  }
  if (act === 'icsToggle') {
    const k = el.dataset.k;
    if (k in icsSel) icsSel[k] = !icsSel[k];
    drawSettings();
    return true;
  }
  if (act === 'icsExport') {
    const g = icsGroups();
    const evs = [];
    Object.keys(icsSel).forEach((k) => {
      if (icsSel[k] && g[k]) evs.push(...g[k]);
    });
    await exportICS(evs, `planner-${today()}.ics`, toast);
    return true;
  }
  if (act === 'resetAll') {
    await resetAll({ applyLook, render, toast });
    return true;
  }
  if (act === 'install') {
    await doInstall(toast);
    return true;
  }
  return false;
}

export function handleSettingsSubmit(f, { render, toast }) {
  const ft = f.dataset.form;
  if (ft === 'catAdd') {
    const name = f.name.value.trim();
    if (!name) return true;
    S.settings.cats.push({ id: rid(), name, color: safeColor(f.color.value) });
    S.settings.updatedAt = Date.now();
    markDirty('settings');
    render();
    drawSettings();
    return true;
  }
  if (ft === 'habAdd') {
    const name = f.name.value.trim();
    if (!name) return true;
    const type = f.type ? f.type.value : 'check';
    const goalNum = f.goalNum ? Math.max(1, +f.goalNum.value || 1) : 1;
    const unit = f.unit ? f.unit.value.trim() : '';
    S.settings.habits.push({
      id: rid(),
      name,
      type,
      goalNum: type === 'num' ? goalNum : 1,
      unit,
      days: [0, 1, 2, 3, 4, 5, 6]
    });
    S.settings.updatedAt = Date.now();
    markDirty('settings');
    render();
    drawSettings();
    toast('عادت اضافه شد');
    return true;
  }
  if (ft === 'rtAdd') {
    const title = f.title.value.trim();
    if (!title) return true;
    S.settings.routines.push({
      id: rid(),
      title,
      start: f.start.value || '',
      end: '',
      cat: f.cat.value || 'personal',
      prio: 1,
      days: [0, 1, 2, 3, 4, 5, 6]
    });
    S.settings.updatedAt = Date.now();
    markDirty('settings');
    render();
    drawSettings();
    toast('روتین اضافه شد');
    return true;
  }
  return false;
}

export function handleSettingsChange(t, { applyLook, render, toast }) {
  if (t.id === 'impFile' && t.files && t.files[0]) {
    doImport(t.files[0], { applyLook, render, toast });
    return true;
  }
  if (t.id === 'impIcs' && t.files && t.files[0]) {
    doImportICS(t.files[0], { render, toast });
    return true;
  }
  if (t.hasAttribute('data-energy-budget')) {
    S.settings.energyBudget = Math.max(60, +t.value || 300);
    S.settings.updatedAt = Date.now();
    markDirty('settings');
    render();
    return true;
  }
  if (t.dataset.pomo) {
    S.settings.pomo[t.dataset.pomo] = Math.max(1, +t.value || 25);
    S.settings.updatedAt = Date.now();
    markDirty('settings');
    return true;
  }
  if (t.hasAttribute('data-pomo-sound')) {
    S.settings.pomo.sound = t.checked;
    S.settings.updatedAt = Date.now();
    markDirty('settings');
    return true;
  }
  if (t.hasAttribute('data-rem-on')) {
    S.settings.remind.on = t.checked;
    S.settings.updatedAt = Date.now();
    markDirty('settings');
    return true;
  }
  if (t.hasAttribute('data-rem-before')) {
    S.settings.remind.before = +t.value;
    S.settings.updatedAt = Date.now();
    markDirty('settings');
    return true;
  }
  if (t.hasAttribute('data-rem-sound')) {
    S.settings.remind.sound = t.checked;
    S.settings.updatedAt = Date.now();
    markDirty('settings');
    return true;
  }
  if (t.dataset.catCol) {
    const c = S.settings.cats.find((x) => x.id === t.dataset.catCol);
    if (c) {
      c.color = safeColor(t.value);
      S.settings.updatedAt = Date.now();
      markDirty('settings');
      render();
    }
    return true;
  }
  if (t.dataset.catName) {
    const c = S.settings.cats.find((x) => x.id === t.dataset.catName);
    if (c && t.value.trim()) {
      c.name = t.value.trim();
      S.settings.updatedAt = Date.now();
      markDirty('settings');
      render();
    }
    return true;
  }
  if (t.dataset.habName) {
    const h = S.settings.habits.find((x) => x.id === t.dataset.habName);
    if (h && t.value.trim()) {
      h.name = t.value.trim();
      S.settings.updatedAt = Date.now();
      markDirty('settings');
      render();
    }
    return true;
  }
  if (t.dataset.habType) {
    const h = S.settings.habits.find((x) => x.id === t.dataset.habType);
    if (h) {
      h.type = t.value;
      if (h.type === 'num' && !h.goalNum) h.goalNum = 8;
      S.settings.updatedAt = Date.now();
      markDirty('settings');
      render();
      drawSettings();
    }
    return true;
  }
  if (t.dataset.habGoal) {
    const h = S.settings.habits.find((x) => x.id === t.dataset.habGoal);
    if (h) {
      h.goalNum = Math.max(1, +t.value || 1);
      S.settings.updatedAt = Date.now();
      markDirty('settings');
      render();
    }
    return true;
  }
  if (t.dataset.habUnit) {
    const h = S.settings.habits.find((x) => x.id === t.dataset.habUnit);
    if (h) {
      h.unit = t.value.trim();
      S.settings.updatedAt = Date.now();
      markDirty('settings');
      render();
    }
    return true;
  }
  return false;
}
