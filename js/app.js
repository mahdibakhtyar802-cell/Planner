import { $, addD, bkey, esc, fa, jlabel, rid, today, weekDates } from './core/date.js';
import { ACCENTS, B, DOCS, S, defaults, findTask, getWeekGoals, itemsOn, merge, normB, normDoc, sampleData, sampleDoc, sanitizeSettings } from './core/state.js';
import { allWeeks, ensure, flush, lsGet, lsKeys, markDirty, setSettingsSaved, setStorageHooks } from './core/storage.js';
import { parseQuick, renderQuickPreview } from './core/quick-parse.js';
import { SY, paintSync, reloadFromLocal, setSyncHooks, syncBtnHtml, syncClick, syncInit, syncMark, syncPull } from './core/sync.js';
import { I } from './ui/icons.js';
import { handleEditorAction, handleEditorInput, openEditor, saveEditor } from './ui/editor.js';
import { consumeComposer, handleComposerAction, handleComposerInput } from './ui/composer.js';
import {
  burstConfetti,
  closeInlineEdit,
  handleCmdInput,
  handleCmdKey,
  handleInlineAction,
  handleInlineTimeChange,
  handleNextAction,
  haptic,
  initDragAndResize,
  initSwipeGestures,
  openCmd,
  openInlineEdit,
  playDoneTone,
  runCmdIndex,
  spawnNextRecur
} from './features/ux.js';
import { allProjectTasks, handleProjLogAction, handleProjLogInput, handleProjLogSubmit } from './views/projects-logbook.js';
import { INST, drawSettings, getStab, handleSettingsAction, handleSettingsChange, handleSettingsSubmit, openSettings } from './ui/settings.js';
import { PM, ensurePomoDate, initPomo, pDur, pFinish, pLeft, pSave, pSet, pomoPaint, setPomoHooks, startFocusOn, unlockAudio } from './features/pomodoro.js';
import { cancelPush, initReminders, openPush, remCheck, remCur, remHide, remSnz, savePush, schedPush, setReminderHooks, sysNotify } from './features/reminders.js';
import { exportICS } from './features/ics-export.js';
import { handleWizardAction, openWizard } from './features/wizard.js';
import { closeFocusMode, drawFocusDialog, openFocusMode, paintFocusDialog, setAmbient, setAmbientVolume } from './features/focus-mode.js';
import { applyTemplate, autoScheduleDay, restoreAutoSchedule, saveDayAsTemplate } from './features/auto-schedule.js';
import { vDay } from './views/day.js';
import { vWeek } from './views/week.js';
import { vMonth } from './views/month.js';
import { vStats } from './views/stats.js';
import { vInbox } from './views/inbox.js';
import { clearDocSamples, planChange, planClick, planInput, planKey, planSubmit, vPlan } from './views/planner.js';

let toastTimer = null;
let undoHandler = null;
let mobSearchOpen = false;

export function toast(msg, undoFn = null) {
  const el = $('#toast');
  if (!el) return;
  undoHandler = typeof undoFn === 'function' ? undoFn : null;
  el.innerHTML = `<span>${esc(msg)}</span>${undoHandler ? `<button type="button" class="btn sm" data-act="toastUndo">برگرداندن</button>` : ''}`;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
    undoHandler = null;
  }, undoHandler ? 5500 : 2800);
}

export function applyLook() {
  const th = S.settings.theme;
  const dark = th === 'dark' || ((th === 'auto' || th === 'system') && matchMedia('(prefers-color-scheme:dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const [ac, ac2] = ACCENTS[S.settings.accent] || ACCENTS.teal;
  document.documentElement.style.setProperty('--accent', dark ? ac2 : ac);
  document.documentElement.style.setProperty('--accent-s', (dark ? ac2 : ac) + '1F');
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = dark ? '#0F1514' : '#EEF2F1';
}

export function renderTop() {
  const top = $('#top');
  if (!top) return;
  const inbCnt = ((S.D.inbox && S.D.inbox.items) || []).length;
  const tabs = [
    ['day', 'امروز'],
    ['week', 'هفته'],
    ['month', 'ماه'],
    ['inbox', inbCnt ? `صندوق (${fa(inbCnt)})` : 'صندوق'],
    ['plan', 'برنامه'],
    ['stats', 'آمار']
  ];
  top.classList.toggle('search-open', mobSearchOpen);
  top.innerHTML = `
    <div class="brand" data-act="goHome" role="button" tabindex="0">
      <img src="icons/icon-192.png" alt="" width="30" height="30" style="border-radius:9px;flex:none">
      <h1>برنامه‌ریز</h1>
    </div>
    <nav class="tabs" aria-label="ناوبری اصلی">
      ${tabs.map(([k, l]) => `<button type="button" aria-pressed="${S.view === k}" data-act="view" data-v="${k}">${l}</button>`).join('')}
    </nav>
    <div class="search ${mobSearchOpen ? 'open' : ''}">
      ${I.search}
      <input id="q" value="${esc(S.q)}" placeholder="جستجو در کارها..." autocomplete="off">
      <div class="sdrop" id="sdrop" hidden></div>
    </div>
    <button type="button" class="iconbtn mob-search-btn" data-act="mobSearch" aria-label="جستجو">${I.search}</button>
    ${syncBtnHtml()}
    <button type="button" class="iconbtn" data-act="pushQuick" title="یادآور جدید" aria-label="یادآور جدید">${I.bell}</button>
    <button type="button" class="iconbtn" data-act="settings" title="تنظیمات" aria-label="تنظیمات">${I.gear}</button>
  `;
}

export function renderBottomNav() {
  const bn = $('#bnav');
  if (!bn) return;
  const inbCnt = ((S.D.inbox && S.D.inbox.items) || []).length;
  const items = [
    ['day', 'امروز', I.day],
    ['week', 'هفته', I.week],
    ['inbox', inbCnt ? `صندوق (${fa(inbCnt)})` : 'صندوق', I.inbox],
    ['plan', 'برنامه', I.plan],
    ['stats', 'آمار', I.stats]
  ];
  bn.innerHTML = items
    .map(
      ([k, l, ic]) => `<button type="button" aria-pressed="${S.view === k}" data-act="view" data-v="${k}">
      ${ic}<span>${l}</span>
    </button>`
    )
    .join('');
  const fab = $('#fab');
  if (fab && !fab.querySelector('svg')) fab.innerHTML = I.plus;
}

export function renderBanner() {
  const b = $('#banner');
  if (!b) return;
  if (S.sample) {
    b.innerHTML = `<div class="banner"><p>این‌ها چند کار نمونه برای شروع هستند. هر وقت خواستی با یک کلیک پاکشان کن.</p><button type="button" class="btn sm" data-act="clearSample">پاک کردن داده‌های نمونه</button></div>`;
    return;
  }
  if (!navigator.onLine) {
    b.innerHTML = `<div class="banner"><p>آفلاین هستی؛ تغییرات روی دستگاه ذخیره می‌شوند و بعد از وصل شدن همگام می‌شوند.</p></div>`;
    return;
  }
  b.innerHTML = '';
}

let lastViewKey = '';
export function render() {
  ensurePomoDate();
  renderTop();
  renderBottomNav();
  renderBanner();
  const main = $('#main');
  if (!main) return;
  const vkey = `${S.view}:${S.cur}:${S.ptab}`;
  const viewChanged = vkey !== lastViewKey;
  lastViewKey = vkey;
  if (S.view === 'day') main.innerHTML = vDay();
  else if (S.view === 'week') main.innerHTML = vWeek();
  else if (S.view === 'month') main.innerHTML = vMonth();
  else if (S.view === 'inbox') main.innerHTML = vInbox();
  else if (S.view === 'plan') main.innerHTML = vPlan();
  else if (S.view === 'stats') main.innerHTML = vStats();
  if (viewChanged) {
    main.classList.remove('view-in');
    void main.offsetWidth;
    main.classList.add('view-in');
    if (S.view === 'day' && S.cur === today()) {
      const tl = $('#tl');
      const nl = $('#tlNow');
      if (tl && nl) tl.scrollTop = Math.max(0, (parseFloat(nl.style.top) || 0) - 90);
    }
  }
  pomoPaint();
  paintSync();
  if ($('#focusDlg')?.open) drawFocusDialog();
}

export function addTask(fields) {
  const d = fields.date || S.cur;
  const t = {
    id: rid(),
    title: (fields.title || '').trim(),
    date: d,
    start: fields.start || '',
    end: fields.end || '',
    est: fields.est || 0,
    spent: 0,
    cat: fields.cat || (S.settings.cats[0] && S.settings.cats[0].id) || 'study',
    prio: fields.prio ?? 1,
    energy: fields.energy || '',
    url: fields.url || '',
    done: false,
    notes: fields.notes || '',
    subs: fields.subs || [],
    created: Date.now(),
    updatedAt: Date.now()
  };
  if (fields.subjId) t.subjId = fields.subjId;
  if (fields.rem != null) t.rem = fields.rem;
  if (fields.recur) t.recur = fields.recur;
  if (fields.projId) t.projId = fields.projId;
  B(d).tasks.push(t);
  markDirty(bkey(d));
  return t;
}

export function addInboxItem(fields) {
  const it = {
    id: rid(),
    title: (fields.title || '').trim(),
    cat: fields.cat || (S.settings.cats[0] && S.settings.cats[0].id) || 'study',
    prio: fields.prio ?? 1,
    est: fields.est || 0,
    energy: fields.energy || '',
    url: fields.url || '',
    created: Date.now()
  };
  S.D.inbox.items.unshift(it);
  markDirty('inbox');
  return it;
}

export function moveTask(id, fromDate, toDate) {
  if (fromDate === toDate) return;
  const fb = B(fromDate);
  const idx = fb.tasks.findIndex((t) => t.id === id);
  if (idx < 0) return;
  const [t] = fb.tasks.splice(idx, 1);
  t.date = toDate;
  t.updatedAt = Date.now();
  B(toDate).tasks.push(t);
  markDirty(bkey(fromDate));
  markDirty(bkey(toDate));
}


function toggleZen() {
  S.zen = !S.zen;
  try {
    localStorage.setItem('pl1:zen', S.zen ? '1' : '0');
  } catch {}
  render();
  toast(S.zen ? 'حالت خلوت فعال شد' : 'حالت عادی برگشت');
}

function toggleTask(id, date) {
  if (!id || !date) return;
  const t = findTask(id, date);
  if (t) {
    t.done = !t.done;
    t.updatedAt = Date.now();
    markDirty(bkey(date));
    if (t.done) {
      haptic(14);
      playDoneTone();
      const spawned = spawnNextRecur(t);
      if (spawned) toast(`تکرار بعدی برای ${jlabel(spawned.nextDate)} ساخته شد`);
      const dayItems = date === today() ? itemsOn(date) : [];
      const dayAllDone = dayItems.length > 0 && dayItems.every((x) => x.done);
      const projTasks = t.projId ? allProjectTasks(t.projId) : [];
      const projAllDone = projTasks.length > 0 && projTasks.every((x) => x.done);
      if (dayAllDone || projAllDone) {
        burstConfetti();
        if (projAllDone) toast('تبریک! همه کارهای پروژه کامل شد 🎉');
        else if (dayAllDone) toast('آفرین! همه کارهای امروز انجام شد 🎉');
      }
    }
    return;
  }
  const cleanId = id.replace(/^[rc]:/, '');
  if (id.startsWith('r:') || id.startsWith('c:') || S.settings.routines.some((r) => r.id === cleanId)) {
    const b = B(date);
    const arr = b.routines[date] || (b.routines[date] = []);
    const key = id.startsWith('c:') ? id : cleanId;
    const i = arr.indexOf(key);
    if (i >= 0) arr.splice(i, 1);
    else {
      arr.push(key);
      haptic(14);
      playDoneTone();
    }
    markDirty(bkey(date));
    return;
  }
  const dlId = id.replace(/^dl:/, '');
  const dl = S.D.term.deadlines.find((x) => x.id === dlId);
  if (dl) {
    dl.done = !dl.done;
    if (dl.done) {
      haptic(14);
      playDoneTone();
    }
    markDirty('term');
  }
}

function moveInboxToDate(id, targetDate) {
  const items = S.D.inbox.items || [];
  const idx = items.findIndex((x) => x.id === id);
  if (idx < 0) return false;
  const [it] = items.splice(idx, 1);
  addTask({
    date: targetDate,
    title: it.title,
    cat: it.cat,
    prio: it.prio,
    est: it.est,
    energy: it.energy,
    url: it.url
  });
  markDirty('inbox');
  return true;
}

function doSearch(q) {
  S.q = q;
  const drop = $('#sdrop');
  if (!drop) return;
  const term = q.trim().toLowerCase();
  if (!term) {
    drop.hidden = true;
    drop.innerHTML = '';
    return;
  }
  const hits = [];
  Object.values(allWeeks()).forEach((b) => {
    (b.tasks || []).forEach((t) => {
      if ((t.title || '').toLowerCase().includes(term) || (t.notes || '').toLowerCase().includes(term)) {
        hits.push(t);
      }
    });
  });
  hits.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  if (!hits.length) {
    drop.innerHTML = `<div class="sitem muted">نتیجه‌ای پیدا نشد</div>`;
  } else {
    drop.innerHTML = hits
      .slice(0, 12)
      .map(
        (t) => `<button type="button" class="sitem" data-act="goday" data-date="${esc(t.date)}">
        <span>${esc(t.title)}</span>
        <span class="muted num">${esc(jlabel(t.date))}</span>
      </button>`
      )
      .join('');
  }
  drop.hidden = false;
}

function routeHash() {
  const h = (location.hash || '').replace(/^#/, '');
  if (!h) return;
  if (h === 'new') {
    S.view = 'day';
    S.cur = today();
    render();
    setTimeout(() => {
      const qa = $('#qa');
      if (qa) qa.focus();
      else openEditor(null, S.cur);
    }, 60);
  } else if (h === 'week') {
    S.view = 'week';
    render();
  } else if (h === 'study') {
    S.view = 'plan';
    S.ptab = 'study';
    render();
  } else if (h === 'term') {
    S.view = 'plan';
    S.ptab = 'term';
    render();
  } else if (h === 'inbox') {
    S.view = 'inbox';
    render();
  }
  history.replaceState(null, '', location.pathname + location.search);
}

// Helper to resolve task id & date from clicked element or ancestor .task / .wt
function taskCtx(el) {
  const row = el.closest('[data-id][data-date]');
  return {
    id: el.dataset.id || (row && row.dataset.id) || '',
    date: el.dataset.date || el.dataset.d || (row && row.dataset.date) || S.cur
  };
}

// Wire cross-module hooks
setStorageHooks({
  syncMark,
  quotaError: () => toast('حافظه مرورگر پر شده؛ یک پشتیبان بگیر و داده‌های قدیمی را پاک کن')
});
setSyncHooks({
  render,
  renderTop,
  applyLook,
  schedPush,
  drawSettings,
  getStab,
  toast
});
setPomoHooks({ render, toast, sysNotify, onPaint: paintFocusDialog });
setReminderHooks({ render, toast });

// Global click delegation
document.addEventListener('click', async (e) => {
  if (!e.target.closest('#inlinePop') && !e.target.closest('[data-act="qEditTime"], [data-act="qEditEnergy"]')) closeInlineEdit();
  const el = e.target.closest('[data-act]');
  if (!el) {
    const sd = $('#sdrop');
    if (sd && !e.target.closest('.search')) sd.hidden = true;
    return;
  }
  const act = el.dataset.act;
  unlockAudio();

  if (act === 'toastUndo') {
    if (undoHandler) {
      const fn = undoHandler;
      undoHandler = null;
      fn();
      const tEl = $('#toast');
      if (tEl) tEl.hidden = true;
    }
    return;
  }
  if (act === 'goHome') {
    S.view = 'day';
    S.cur = today();
    render();
    return;
  }
  if (act === 'view') {
    S.view = el.dataset.v;
    render();
    return;
  }
  if (act === 'mobSearch') {
    mobSearchOpen = !mobSearchOpen;
    renderTop();
    if (mobSearchOpen) setTimeout(() => $('#q')?.focus(), 30);
    return;
  }
  if (act === 'fabNew') {
    if (S.view === 'inbox') {
      $('#inboxIn')?.focus();
    } else {
      openEditor(null, S.cur);
    }
    return;
  }
  if (act === 'settings') {
    openSettings(el.dataset.tab || 'general');
    return;
  }
  if (act === 'shift') {
    S.cur = addD(S.cur, +el.dataset.n || 0);
    await ensure([S.cur, addD(S.cur, -1), addD(S.cur, -7), addD(S.cur, -14), ...weekDates(S.cur, S.settings.weekStart)]);
    render();
    return;
  }
  if (act === 'month') {
    const d = new Date(S.cur + 'T12:00:00');
    d.setMonth(d.getMonth() + (+el.dataset.n || 0));
    S.cur = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    render();
    return;
  }
  if (act === 'today') {
    S.cur = today();
    await ensure([S.cur, addD(S.cur, -1), addD(S.cur, -7), addD(S.cur, -14), ...weekDates(S.cur, S.settings.weekStart)]);
    render();
    return;
  }
  if (act === 'goday') {
    S.cur = el.dataset.date || el.dataset.d || S.cur;
    S.view = 'day';
    await ensure([S.cur]);
    render();
    return;
  }
  if (act === 'filter') {
    S.filter = el.dataset.c || el.dataset.cat || 'all';
    render();
    return;
  }
  if (act === 'hideDone') {
    S.hideDone = !S.hideDone;
    render();
    return;
  }
  if (act === 'toggle') {
    const { id, date } = taskCtx(el);
    if (!id) return;
    toggleTask(id, date);
    render();
    return;
  }
  if (act === 'sub') {
    const { id, date } = taskCtx(el);
    const t = findTask(id, date);
    if (t && t.subs) {
      const sub = t.subs.find((s) => s.id === el.dataset.sid);
      if (sub) {
        sub.d = !sub.d;
        t.updatedAt = Date.now();
        markDirty(bkey(t.date));
        render();
      }
    }
    return;
  }
  if (act === 'edit') {
    const { id, date } = taskCtx(el);
    if (id) openEditor(id, date);
    return;
  }
  if (act === 'fillGap') {
    openEditor(null, S.cur, { date: S.cur, start: el.dataset.start || '', end: el.dataset.end || '' });
    return;
  }
  if (act === 'autoSched') {
    const d = S.cur;
    const res = autoScheduleDay(d);
    if (res.scheduledCount === 0) {
      toast(res.overflowCount ? 'فضای خالی کافی در تایم‌لاین امروز نیست' : 'کار بی‌زمانی برای چیدمان وجود ندارد');
    } else {
      render();
      const msg = res.overflowCount
        ? `${fa(res.scheduledCount)} کار چیده شد (${fa(res.overflowCount)} کار جا نشد)`
        : `${fa(res.scheduledCount)} کار در فاصله‌های خالی چیده شد`;
      toast(msg, () => {
        restoreAutoSchedule(d, res.backup);
        render();
      });
    }
    return;
  }
  if (act === 'saveTpl') {
    const name = prompt('نام این الگو را بنویس (مثلاً: روز کلاس آزمایشگاه):');
    if (name && saveDayAsTemplate(name, S.cur)) {
      render();
      toast('الگوی روز ذخیره شد');
    } else if (name) {
      toast('برای ذخیره الگو، حداقل یک کار زمان‌دار در امروز لازم است');
    }
    return;
  }
  if (act === 'tomorrow') {
    const { id, date } = taskCtx(el);
    if (!id) return;
    moveTask(id, date, addD(date, 1));
    render();
    toast('به فردا منتقل شد');
    return;
  }
  if (act === 'toToday') {
    const { id, date } = taskCtx(el);
    if (!id) return;
    moveTask(id, date, today());
    render();
    toast('به امروز منتقل شد');
    return;
  }
  if (act === 'allToToday') {
    const td = today();
    let cnt = 0;
    Object.values(allWeeks()).forEach((b) => {
      (b.tasks || [])
        .filter((t) => !t.done && t.date < td)
        .slice()
        .forEach((t) => {
          moveTask(t.id, t.date, td);
          cnt++;
        });
    });
    render();
    if (cnt) toast(`${fa(cnt)} کار معوق به امروز منتقل شد`);
    return;
  }
  if (act === 'habit') {
    const d = el.dataset.date || S.cur;
    const hid = el.dataset.h;
    const b = B(d);
    const arr = b.habits[d] || (b.habits[d] = []);
    const i = arr.indexOf(hid);
    if (i >= 0) arr.splice(i, 1);
    else {
      arr.push(hid);
      // Clear skip if marked done
      if (b.habitSkip && b.habitSkip[d]) b.habitSkip[d] = b.habitSkip[d].filter((x) => x !== hid);
    }
    markDirty(bkey(d));
    render();
    return;
  }
  if (act === 'habitNum') {
    const d = el.dataset.date || S.cur;
    const hid = el.dataset.h;
    const delta = +el.dataset.delta || 1;
    const b = B(d);
    b.habitNum = b.habitNum || {};
    b.habitNum[d] = b.habitNum[d] || {};
    const next = Math.max(0, (b.habitNum[d][hid] || 0) + delta);
    b.habitNum[d][hid] = next;
    if (next > 0 && b.habitSkip && b.habitSkip[d]) {
      b.habitSkip[d] = b.habitSkip[d].filter((x) => x !== hid);
    }
    markDirty(bkey(d));
    render();
    return;
  }
  if (act === 'habitSkip') {
    const d = el.dataset.date || S.cur;
    const hid = el.dataset.h;
    const b = B(d);
    b.habitSkip = b.habitSkip || {};
    const arr = b.habitSkip[d] || (b.habitSkip[d] = []);
    const i = arr.indexOf(hid);
    if (i >= 0) arr.splice(i, 1);
    else arr.push(hid);
    markDirty(bkey(d));
    render();
    toast(i >= 0 ? 'مرخصی عادت لغو شد' : 'مرخصی ثبت شد (استریک حفظ می‌شود)');
    return;
  }
  if (act === 'inboxTo') {
    if (moveInboxToDate(el.dataset.id, el.dataset.d || today())) {
      render();
      toast(`به ${jlabel(el.dataset.d || today())} منتقل شد`);
    }
    return;
  }
  if (act === 'inboxDel') {
    const items = S.D.inbox.items || [];
    const idx = items.findIndex((x) => x.id === el.dataset.id);
    if (idx >= 0) {
      const [rem] = items.splice(idx, 1);
      markDirty('inbox');
      render();
      toast('از صندوق حذف شد', () => {
        S.D.inbox.items.unshift(rem);
        markDirty('inbox');
        render();
      });
    }
    return;
  }
  if (act === 'goal') {
    const gl = getWeekGoals(S.cur);
    const g = gl.find((x) => x.id === el.dataset.g);
    if (g) {
      g.d = !g.d;
      markDirty(bkey(S.cur));
      render();
    }
    return;
  }
  if (act === 'delGoal') {
    const gl = getWeekGoals(S.cur);
    const i = gl.findIndex((x) => x.id === el.dataset.g);
    if (i >= 0) {
      gl.splice(i, 1);
      markDirty(bkey(S.cur));
      render();
    }
    return;
  }
  if (act === 'focus') {
    const { id, date } = taskCtx(el);
    if (id) startFocusOn(id, date);
    return;
  }
  if (act === 'focusOpen') {
    openFocusMode();
    return;
  }
  if (act === 'focusClose') {
    closeFocusMode();
    return;
  }
  if (act === 'focusDone') {
    const t = findTask(el.dataset.id, el.dataset.date);
    if (t) {
      t.done = true;
      t.updatedAt = Date.now();
      markDirty(bkey(t.date));
      closeFocusMode();
      render();
      toast('آفرین! کار انجام شد');
    }
    return;
  }
  if (act === 'ambient') {
    setAmbient(el.dataset.s || 'off');
    drawFocusDialog();
    return;
  }
  if (act === 'gofocus') {
    openFocusMode();
    return;
  }
  if (act === 'pmode') {
    pSet(el.dataset.m);
    return;
  }
  if (act === 'pstart') {
    if (PM.run) {
      PM.left = pLeft();
      PM.run = false;
      PM.end = 0;
    } else {
      PM.run = true;
      PM.end = Date.now() + (PM.left || pDur(PM.mode)) * 1000;
    }
    pSave();
    pomoPaint();
    render();
    return;
  }
  if (act === 'preset') {
    PM.run = false;
    PM.end = 0;
    PM.left = pDur(PM.mode);
    pSave();
    pomoPaint();
    render();
    return;
  }
  if (act === 'pskip') {
    pFinish();
    return;
  }
  if (act === 'pushQuick') {
    openPush({ date: S.cur });
    return;
  }
  if (act === 'pushTask') {
    const { id, date } = taskCtx(el);
    const t = findTask(id, date);
    if (t) openPush({ text: t.title, date: t.date, time: t.start || '', taskId: t.id, tdate: t.date });
    return;
  }
  if (act === 'pushClose') {
    const dlg = $('#pushDlg');
    if (dlg && dlg.open) dlg.close();
    return;
  }
  if (act === 'pushCancel') {
    cancelPush(el.dataset.tid);
    const dlg = $('#pushDlg');
    if (dlg && dlg.open) dlg.close();
    return;
  }
  if (act === 'icsPush') {
    const f = $('#pushForm');
    if (f) {
      const ev = {
        uid: 'rem-' + rid(),
        title: f.text.value.trim() || 'یادآور',
        date: f.date.value || S.cur,
        start: f.time.value || '09:00',
        end: '',
        rem: 0
      };
      await exportICS([ev], `reminder-${ev.date}.ics`, toast);
    }
    return;
  }
  if (act === 'remClose') {
    remHide();
    return;
  }
  if (act === 'remSnooze') {
    if (remCur) {
      const m = +el.dataset.m || 10;
      remSnz[remCur.key] = Date.now() + m * 60000;
      toast(`یادآور برای ${fa(m)} دقیقه بعد به تعویق افتاد`);
    }
    remHide();
    return;
  }
  if (act === 'remDone') {
    if (remCur && remCur.id && remCur.date) {
      const t = findTask(remCur.id, remCur.date);
      if (t) {
        t.done = true;
        t.updatedAt = Date.now();
        markDirty(bkey(t.date));
        render();
      }
    }
    remHide();
    return;
  }
  if (act === 'remFocus') {
    if (remCur && remCur.id && remCur.date) startFocusOn(remCur.id, remCur.date);
    remHide();
    return;
  }
  if (act === 'wizOpen') {
    openWizard(el.dataset.m || '');
    return;
  }
  if (act === 'clearSample') {
    S.sample = false;
    Object.keys(allWeeks()).forEach((k) => {
      const b = S.B[k] || normB(lsGet(k));
      S.B[k] = b;
      const before = (b.tasks || []).length;
      b.tasks = (b.tasks || []).filter((t) => !t.sample);
      if (b.tasks.length !== before) markDirty(k);
    });
    clearDocSamples();
    render();
    toast('داده‌های نمونه پاک شدند');
    return;
  }
  if (act === 'clearDocSample') {
    clearDocSamples();
    render();
    toast('نمونه‌ها پاک شدند');
    return;
  }
  if (act === 'swUpdate') {
    if (INST.swWaiting) INST.swWaiting.postMessage({ type: 'SKIP_WAITING' });
    else location.reload();
    return;
  }

  // v3.5 UX & Feature actions
  if (act === 'toggleZen') { toggleZen(); return; }
  if (act === 'cmdOpen') { openCmd(); return; }
  if (act === 'cmdClose') { const d = $('#cmdDlg'); if (d && d.open) d.close(); return; }
  if (act === 'cmdRun') {
    runCmdIndex(+el.dataset.idx, { render, openEditor, openSettings, openWizard, toggleZen, applyLook, ensure });
    return;
  }
  if (act === 'qEditTime' || act === 'qEditEnergy') {
    const { id, date } = taskCtx(el);
    if (id && date) openInlineEdit(act === 'qEditTime' ? 'time' : 'energy', el, id, date);
    return;
  }
  if (handleInlineAction(act, el, { render, toast })) return;
  if (handleNextAction(act, el, { toggleTask, startFocus: startFocusOn, render })) return;
  if (handleProjLogAction(act, el, { render, toast })) return;

  // Delegate to sub-modules
  if (handleComposerAction(act, el)) return;
  if (handleEditorAction(act, el, { render, toast, openPush })) return;
  if (await handleSettingsAction(act, el, { applyLook, render, toast })) return;
  if (handleWizardAction(act, el, { addTask, moveTask, render, toast })) return;
  if (await syncClick(act)) return;
  planClick(act, el, { addTask, render, toast });
});

// Form submissions
document.addEventListener('submit', async (e) => {
  const f = e.target;
  if (!f || f.tagName !== 'FORM') return;
  e.preventDefault();
  if (f.id === 'qform') {
    const res = consumeComposer(S.cur);
    if (!res) return;
    const { d, o, toInbox } = res;
    if (toInbox) {
      addInboxItem(o);
      toast(`در صندوق ورودی ذخیره شد: ${o.title}`);
    } else {
      addTask({ ...o, date: d });
      toast(`اضافه شد: ${o.title}`);
    }
    render();
    return;
  }
  if (f.id === 'inboxForm') {
    const inp = $('#inboxIn');
    const raw = (inp && inp.value.trim()) || '';
    if (!raw) return;
    const { o } = parseQuick(raw, S.cur);
    if (!o.title) return;
    addInboxItem(o);
    inp.value = '';
    render();
    toast('در صندوق ورودی ذخیره شد');
    return;
  }
  if (f.id === 'gform') {
    const inp = $('#ga');
    const title = (inp && inp.value.trim()) || '';
    if (!title) return;
    const gl = getWeekGoals(S.cur);
    gl.push({ id: rid(), t: title, d: false });
    markDirty(bkey(S.cur));
    inp.value = '';
    render();
    return;
  }
  if (f.id === 'edForm') {
    saveEditor({ render, toast });
    return;
  }
  if (f.id === 'pushForm') {
    await savePush();
    return;
  }
  if (handleSettingsSubmit(f, { render, toast })) return;
  planSubmit(f, { render, toast });
});

// Input & change listeners
document.addEventListener('input', (e) => {
  const t = e.target;
  if (!t) return;
  if (t.id === 'q') {
    doSearch(t.value);
    return;
  }
  if (handleComposerInput(t)) return;
  if (t.id === 'note') {
    B(S.cur).notes[S.cur] = t.value;
    markDirty(bkey(S.cur));
    return;
  }
  if (t.id === 'ambVol') {
    setAmbientVolume(t.value);
    return;
  }
  if (handleEditorInput(t)) return;
  planInput(t);
});

document.addEventListener('change', (e) => {
  const t = e.target;
  if (!t) return;
  if (t.id === 'jump' && t.value) {
    S.cur = t.value;
    ensure([S.cur]).then(render);
    return;
  }
  if (t.id === 'sortSel') {
    S.settings.sort = t.value;
    S.settings.updatedAt = Date.now();
    markDirty('settings');
    render();
    return;
  }
  if (t.id === 'tplPick' && t.value) {
    const n = applyTemplate(t.value, S.cur);
    t.value = '';
    render();
    toast(n ? `${fa(n)} بلوک از الگو به امروز اضافه شد` : 'بلوک‌های این الگو قبلاً در امروز وجود دارند');
    return;
  }
  if (t.id === 'ptask') {
    PM.task = t.value || '';
    PM.tdate = today();
    pSave();
    return;
  }
  if (t.id === 'psubj') {
    PM.subj = t.value || '';
    pSave();
    return;
  }
  if (t.closest('#pushForm') && t.name === 'date') {
    const lbl = t.closest('.jdate-wrap')?.querySelector('.jdate-lbl');
    if (lbl) lbl.textContent = jlabel(t.value);
    return;
  }
  if (handleComposerInput(t)) return;
  if (handleSettingsChange(t, { applyLook, render, toast })) return;
  planChange(t, render);
});

// Enter key on week quick-add inputs (.wadd) + global keyboard shortcuts
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target && e.target.classList.contains('wadd')) {
    e.preventDefault();
    const d = e.target.dataset.addday;
    const raw = e.target.value.trim();
    if (!raw || !d) return;
    const { o } = parseQuick(raw, d);
    if (!o.title) return;
    addTask({ ...o, date: d });
    e.target.value = '';
    render();
    return;
  }
  if (planKey(e, render)) return;
  const tag = (e.target && e.target.tagName) || '';
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || e.ctrlKey || e.metaKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'n' || k === 'د') {
    e.preventDefault();
    const qa = $('#qa');
    if (qa) qa.focus();
    else openEditor(null, S.cur);
  } else if (k === 'z' || k === 'ظ') {
    e.preventDefault();
    toggleZen();
  } else if (k === 't' || k === 'ف') {
    e.preventDefault();
    S.cur = today();
    render();
  } else if (['1', '2', '3', '4', '5', '6'].includes(k)) {
    const map = { 1: 'day', 2: 'week', 3: 'month', 4: 'inbox', 5: 'plan', 6: 'stats' };
    S.view = map[k];
    render();
  } else if (e.key === 'ArrowLeft') {
    if (S.view === 'day' || S.view === 'week') {
      S.cur = addD(S.cur, S.view === 'week' ? 7 : 1);
      render();
    }
  } else if (e.key === 'ArrowRight') {
    if (S.view === 'day' || S.view === 'week') {
      S.cur = addD(S.cur, S.view === 'week' ? -7 : -1);
      render();
    }
  }
});

// Drag & Drop in Week View (both tasks between days AND Inbox chips onto days!)
let dragData = null;
document.addEventListener('dragstart', (e) => {
  const card = e.target.closest('.wt[draggable="true"]');
  if (card) {
    dragData = { kind: 'task', id: card.dataset.id, d: card.dataset.date };
    e.dataTransfer.effectAllowed = 'move';
    card.classList.add('dragging');
    return;
  }
  const ichip = e.target.closest('[data-inbox-id][draggable="true"]');
  if (ichip) {
    dragData = { kind: 'inbox', id: ichip.dataset.inboxId };
    e.dataTransfer.effectAllowed = 'move';
    ichip.classList.add('dragging');
  }
});
document.addEventListener('dragend', (e) => {
  document.querySelectorAll('.dragging').forEach((c) => c.classList.remove('dragging'));
  document.querySelectorAll('.wcol.over').forEach((c) => c.classList.remove('over'));
  dragData = null;
});
document.addEventListener('dragover', (e) => {
  const col = e.target.closest('.wcol[data-drop]');
  if (!col || !dragData) return;
  e.preventDefault();
  col.classList.add('over');
});
document.addEventListener('dragleave', (e) => {
  const col = e.target.closest('.wcol[data-drop]');
  if (col) col.classList.remove('over');
});
document.addEventListener('drop', (e) => {
  const col = e.target.closest('.wcol[data-drop]');
  if (!col || !dragData) return;
  e.preventDefault();
  col.classList.remove('over');
  const targetDate = col.dataset.drop;
  if (targetDate) {
    if (dragData.kind === 'inbox') {
      if (moveInboxToDate(dragData.id, targetDate)) {
        render();
        toast(`از صندوق به ${jlabel(targetDate)} منتقل شد`);
      }
    } else if (dragData.kind === 'task' && targetDate !== dragData.d) {
      moveTask(dragData.id, dragData.d, targetDate);
      render();
      toast(`منتقل شد به ${jlabel(targetDate)}`);
    }
  }
  dragData = null;
});

// Touch Swipe on #dayHead to switch days on mobile
let touchStartX = 0;
let touchStartY = 0;
document.addEventListener(
  'touchstart',
  (e) => {
    if (!e.target.closest('#dayHead')) return;
    const t = e.touches[0];
    touchStartX = t.clientX;
    touchStartY = t.clientY;
  },
  { passive: true }
);
document.addEventListener(
  'touchend',
  (e) => {
    if (!touchStartX || !e.target.closest('#dayHead')) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStartX;
    const dy = Math.abs(t.clientY - touchStartY);
    touchStartX = 0;
    if (Math.abs(dx) > 55 && dy < 45) {
      S.cur = addD(S.cur, dx > 0 ? 1 : -1);
      render();
    }
  },
  { passive: true }
);

// Midnight rollover checker
function checkMidnight() {
  const nowDay = today();
  if (nowDay !== S.lastToday) {
    const wasOnToday = S.cur === S.lastToday;
    S.lastToday = nowDay;
    if (wasOnToday) S.cur = nowDay;
    ensurePomoDate();
    render();
  }
}

// Service Worker registration + update bar
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker
    .register('./sw.js', { updateViaCache: 'none' })
    .then((reg) => {
      INST.swReg = reg;
      const showUpd = (w) => {
        INST.swWaiting = w;
        const bar = $('#upd');
        if (bar) {
          bar.innerHTML = `<span>نسخه جدید آماده است</span><button type="button" class="btn sm pri" data-act="swUpdate">به‌روزرسانی</button>`;
          bar.hidden = false;
        }
      };
      if (reg.waiting) showUpd(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const nw = reg.installing;
        if (!nw) return;
        nw.addEventListener('statechange', () => {
          if (nw.state === 'installed' && navigator.serviceWorker.controller) showUpd(nw);
        });
      });
    })
    .catch(() => {});

  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    location.reload();
  });
}

// Boot local state
async function boot() {
  const rawSet = lsGet('settings');
  if (rawSet) {
    S.settings = sanitizeSettings(merge(defaults(), rawSet));
    setSettingsSaved(true);
  } else {
    S.settings = defaults();
    setSettingsSaved(false);
  }
  DOCS.forEach((k) => {
    const raw = lsGet(k);
    S.D[k] = raw ? normDoc(k, raw) : sampleDoc(k);
  });
  if (S.settings.push && typeof S.settings.push === 'object' && Object.keys(S.settings.push).length) {
    S.D.reminders.items = Object.assign({}, S.D.reminders.items, S.settings.push);
    delete S.settings.push;
    markDirty('reminders');
    markDirty('settings');
  }
  const hasAnyWeek = lsKeys().some((k) => /^w-\d{4}-\d{2}-\d{2}$/.test(k));
  if (!rawSet && !hasAnyWeek) {
    sampleData();
    S.sample = true;
  } else {
    await ensure([S.cur, addD(S.cur, -1), addD(S.cur, -7), addD(S.cur, -14), ...weekDates(S.cur, S.settings.weekStart)]);
  }

  applyLook();
  initPomo();
  initReminders();
  render();
  routeHash();
  try { S.zen = localStorage.getItem('pl1:zen') === '1'; } catch {}
  try {
    const co = JSON.parse(localStorage.getItem('pl1:cardOpen') || 'null');
    if (co && typeof co === 'object') S.cardOpen = { ...S.cardOpen, ...co };
  } catch {}
  document.addEventListener('toggle', (e) => {
    const det = e.target;
    if (det && det.tagName === 'DETAILS' && det.dataset && det.dataset.card) {
      S.cardOpen[det.dataset.card] = det.open;
      try { localStorage.setItem('pl1:cardOpen', JSON.stringify(S.cardOpen)); } catch {}
    }
  }, true);
  initSwipeGestures({ toggleTask, moveTask, render, toast });
  initDragAndResize({ render, toast });
  registerSW();
  syncInit();

  setInterval(checkMidnight, 60000);
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  INST.ev = e;
});
window.addEventListener('hashchange', routeHash);
window.addEventListener('online', () => {
  renderBanner();
  if (SY.user) syncPull();
});
window.addEventListener('offline', renderBanner);
window.addEventListener('pagehide', flush);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    flush();
  } else {
    checkMidnight();
    remCheck();
    if (SY.user && navigator.onLine) syncPull();
  }
});
window.addEventListener('storage', (e) => {
  if (e.key && e.key.startsWith('pl1:')) reloadFromLocal();
});
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', applyLook);

boot();
