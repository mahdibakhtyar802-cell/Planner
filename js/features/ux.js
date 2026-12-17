import { $, addD, bkey, esc, fa, fmtMin, fmtRange, fmtT, jlabel, minToTime, rid, today, toMin } from '../core/date.js';
import { B, catOf, ENERGY, findTask, itemsOn, plannedMin, S } from '../core/state.js';
import { markDirty } from '../core/storage.js';
import { I } from '../ui/icons.js';

/* ---------- 1. Smart Recurring Tasks ---------- */
export const RECUR_OPTS = [
  ['', 'بدون تکرار'],
  ['daily', 'هر روز'],
  ['every2', 'هر ۲ روز'],
  ['every3', 'هر ۳ روز'],
  ['weekly', 'هر هفته'],
  ['monthly', 'هر ماه'],
  ['after2', '۲ روز بعد از انجام'],
  ['after7', '۱ هفته بعد از انجام']
];

export function recurLabel(code) {
  const hit = RECUR_OPTS.find(([k]) => k === code);
  return hit ? hit[1] : '';
}

export function nextRecurDate(fromDate, code) {
  const base = fromDate || today();
  if (code === 'daily') return addD(base, 1);
  if (code === 'every2') return addD(base, 2);
  if (code === 'every3') return addD(base, 3);
  if (code === 'weekly') return addD(base, 7);
  if (code === 'monthly') return addD(base, 30);
  if (code === 'after2') return addD(today(), 2);
  if (code === 'after7') return addD(today(), 7);
  return '';
}

export function spawnNextRecur(t) {
  if (!t || !t.recur || t.recurSpawned) return null;
  const nd = nextRecurDate(t.date, t.recur);
  if (!nd) return null;
  t.recurSpawned = true;
  const next = {
    id: rid(),
    title: t.title,
    date: nd,
    start: t.start || '',
    end: t.end || '',
    est: t.est || 0,
    spent: 0,
    cat: t.cat || 'work',
    prio: t.prio ?? 1,
    energy: t.energy || '',
    url: t.url || '',
    recur: t.recur,
    projId: t.projId || '',
    subjId: t.subjId || '',
    done: false,
    notes: t.notes || '',
    subs: (t.subs || []).map((s) => ({ id: rid(), t: s.t, d: false })),
    created: Date.now(),
    updatedAt: Date.now()
  };
  if (t.rem != null) next.rem = t.rem;
  B(nd).tasks.push(next);
  markDirty(bkey(nd));
  return { nextDate: nd, task: next };
}

/* ---------- 2. Haptics & Subtle Completion Sound ---------- */
export function haptic(ms = 12) {
  try {
    if (navigator && typeof navigator.vibrate === 'function') navigator.vibrate(ms);
  } catch {}
}

let actx = null;
export function playDoneTone() {
  if (!S.settings?.pomo?.sound) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!actx) actx = new AC();
    if (actx.state === 'suspended') actx.resume();
    const now = actx.currentTime;
    const notes = [587.33, 880]; // D5 -> A5 gentle chime
    notes.forEach((freq, i) => {
      const osc = actx.createOscillator();
      const g = actx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      g.gain.setValueAtTime(0.001, now + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.06, now + i * 0.08 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.22);
      osc.connect(g);
      g.connect(actx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.24);
    });
  } catch {}
}

/* ---------- 3. "What Now?" Pick Next Task Overlay ---------- */
let nextQueue = [];
let nextIdx = 0;

function rankNextTasks() {
  const t0 = today();
  const now = new Date();
  const nowM = now.getHours() * 60 + now.getMinutes();
  const isMorning = now.getHours() < 14;
  const list = itemsOn(t0).filter((x) => !x.done);
  return list
    .map((x) => {
      let score = 0;
      let reason = 'پیشنهاد هوشمند برای الان';
      if (x.start) {
        const sm = toMin(x.start);
        const em = x.end ? toMin(x.end) : sm + (x.est || 30);
        if (nowM >= sm - 15 && nowM <= em) {
          score += 100;
          reason = 'زمانش همین الان است';
        } else if (sm > nowM && sm - nowM <= 45) {
          score += 65;
          reason = 'تا لحظاتی دیگر شروع می‌شود';
        } else if (sm < nowM) {
          score += 50;
          reason = 'ساعتش گذشته و هنوز مانده';
        }
      }
      if (x.prio === 2) {
        score += 35;
        if (score < 80) reason = 'اولویت بالا (مهم)';
      }
      if (isMorning && x.energy === 'high') {
        score += 18;
        if (score < 40) reason = 'مناسب برای انرژی صبح';
      } else if (!isMorning && x.energy === 'low') {
        score += 14;
        if (score < 40) reason = 'کار سبک و سریع برای این ساعت';
      }
      if (x.est && x.est <= 25) score += 10;
      return { x, score, reason };
    })
    .sort((a, b) => b.score - a.score);
}

export function openNextTask() {
  const dlg = $('#nextDlg');
  if (!dlg) return;
  nextQueue = rankNextTasks();
  nextIdx = 0;
  drawNextTask();
  if (!dlg.open) dlg.showModal();
}

function drawNextTask() {
  const dlg = $('#nextDlg');
  if (!dlg) return;
  if (!nextQueue.length) {
    dlg.innerHTML = `<div class="dlg-body next-box">
      <div class="dlg-h"><h3>الان چیکار کنم؟</h3><button type="button" class="iconbtn" data-act="nextClose" aria-label="بستن">${I.x}</button></div>
      <div class="next-empty">
        <div class="next-ico">🎉</div>
        <b>همه‌ی کارهای امروزت انجام شده!</b>
        <p class="muted">استراحت کن یا اگر کار جدیدی به ذهنت رسید اضافه کن.</p>
      </div>
      <div class="dlg-f"><button type="button" class="btn pri" data-act="nextClose">عالیه</button></div>
    </div>`;
    return;
  }
  const item = nextQueue[nextIdx % nextQueue.length];
  const t = item.x;
  const c = catOf(t.cat);
  const en = t.energy && ENERGY[t.energy] ? ENERGY[t.energy] : null;
  const pm = plannedMin(t);
  dlg.innerHTML = `<div class="dlg-body next-box">
    <div class="dlg-h">
      <h3>الان روی این کار تمرکز کن</h3>
      <button type="button" class="iconbtn" data-act="nextClose" aria-label="بستن">${I.x}</button>
    </div>
    <div class="next-reason">${esc(item.reason)}</div>
    <div class="next-card">
      <div class="next-ttl">${esc(t.title)}</div>
      <div class="meta">
        <span class="chip"><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</span>
        ${t.start ? `<span class="chip num">${I.clock}${fmtRange(t.start, t.end)}</span>` : ''}
        ${pm ? `<span class="chip num">${fmtMin(pm)}</span>` : ''}
        ${en ? `<span class="chip"><i class="dot" style="background:${en[1]}"></i>${en[0]}</span>` : ''}
        ${t.prio === 2 ? '<span class="tag hi">مهم</span>' : ''}
      </div>
    </div>
    <div class="next-acts">
      <button type="button" class="btn pri" data-act="nextFocus" data-id="${esc(t.id)}" data-date="${esc(t.date)}">${I.play} شروع تمرکز</button>
      <button type="button" class="btn ok-btn" data-act="nextDone" data-id="${esc(t.id)}" data-date="${esc(t.date)}">${I.chk} انجام شد!</button>
      ${
        nextQueue.length > 1
          ? `<button type="button" class="btn ghost" data-act="nextSkip">کار بعدی (${fa((nextIdx % nextQueue.length) + 1)} از ${fa(nextQueue.length)})</button>`
          : ''
      }
    </div>
  </div>`;
}

export function handleNextAction(act, el, { toggleTask, startFocus, render }) {
  const dlg = $('#nextDlg');
  if (act === 'nextOpen') {
    openNextTask();
    return true;
  }
  if (act === 'nextClose') {
    if (dlg && dlg.open) dlg.close();
    return true;
  }
  if (act === 'nextSkip') {
    nextIdx = (nextIdx + 1) % Math.max(1, nextQueue.length);
    drawNextTask();
    return true;
  }
  if (act === 'nextDone') {
    toggleTask(el.dataset.id, el.dataset.date);
    nextQueue = rankNextTasks();
    nextIdx = 0;
    drawNextTask();
    render();
    return true;
  }
  if (act === 'nextFocus') {
    if (dlg && dlg.open) dlg.close();
    startFocus(el.dataset.id, el.dataset.date);
    return true;
  }
  return false;
}

/* ---------- 4. Desktop Command Palette (Ctrl+K / Cmd+K) ---------- */
let cmdItems = [];
let cmdSel = 0;
let cmdQ = '';

function buildCmdItems(q) {
  const term = (q || '').trim().toLowerCase();
  const actions = [
    { type: 'act', id: 'newTask', label: 'افزودن کار جدید', sub: 'باز کردن فرم سریع', kbd: 'N' },
    { type: 'act', id: 'nextTask', label: 'الان چیکار کنم؟', sub: 'پیشنهاد هوشمند کار بعدی', kbd: '' },
    { type: 'act', id: 'toggleZen', label: S.zen ? 'خروج از حالت خلوت (Zen)' : 'فعال‌کردن حالت خلوت (Zen)', sub: 'مخفی‌سازی کارت‌های جانبی', kbd: 'Z' },
    { type: 'act', id: 'wizDay', label: 'برنامه‌ریزی صبحگاهی و مرور شبانه', sub: 'ویزارد روزانه', kbd: '' },
    { type: 'act', id: 'wizWeek', label: 'مرور هفتگی', sub: 'جمع‌بندی هفته', kbd: '' },
    { type: 'act', id: 'toggleTheme', label: 'تغییر تم روشن / تیره', sub: 'تغییر فوری ظاهر برنامه', kbd: '' },
    { type: 'nav', id: 'day', label: 'رفتن به نمای امروز', sub: 'نمای روزانه', kbd: '1' },
    { type: 'nav', id: 'week', label: 'رفتن به نمای هفته', sub: 'نمای هفتگی', kbd: '2' },
    { type: 'nav', id: 'month', label: 'رفتن به نمای ماه', sub: 'تقویم ماهانه', kbd: '3' },
    { type: 'nav', id: 'inbox', label: 'رفتن به صندوق ورودی', sub: 'کارهای بی‌تاریخ', kbd: '4' },
    { type: 'nav', id: 'projects', label: 'رفتن به پروژه‌ها', sub: 'مدیریت پروژه‌ها و پیشرفت', kbd: '' },
    { type: 'nav', id: 'logbook', label: 'دفترچه کارهای انجام‌شده (Logbook)', sub: 'آرشیو قابل جستجو', kbd: '' },
    { type: 'nav', id: 'stats', label: 'رفتن به آمار و گزارش', sub: 'نمودارهای تمرکز و عادت', kbd: '6' },
    { type: 'act', id: 'openSet', label: 'تنظیمات برنامه', sub: 'دسته‌ها، عادت‌ها، همگام‌سازی', kbd: '' }
  ];

  const out = [];
  for (const a of actions) {
    if (!term || a.label.toLowerCase().includes(term) || a.sub.toLowerCase().includes(term)) out.push(a);
  }

  if (term.length >= 2) {
    const taskHits = [];
    for (const b of Object.values(S.B)) {
      for (const t of b.tasks || []) {
        if ((t.title || '').toLowerCase().includes(term)) {
          taskHits.push({ type: 'task', id: t.id, date: t.date, label: t.title, sub: `${t.done ? '✓ ' : ''}${jlabel(t.date)}`, kbd: '' });
        }
      }
    }
    taskHits.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    out.push(...taskHits.slice(0, 8));
  }
  return out;
}

export function openCmd() {
  const dlg = $('#cmdDlg');
  if (!dlg) return;
  cmdQ = '';
  cmdSel = 0;
  cmdItems = buildCmdItems('');
  dlg.innerHTML = `<div class="dlg-body cmd-box">
    <div class="cmd-head">
      ${I.search}
      <input id="cmdIn" placeholder="جستجوی فرمان، بخش یا کار… (↑↓ و Enter)" autocomplete="off">
      <button type="button" class="iconbtn" data-act="cmdClose" aria-label="بستن">${I.x}</button>
    </div>
    <div id="cmdList" class="cmd-list">${renderCmdList()}</div>
  </div>`;
  if (!dlg.open) dlg.showModal();
  setTimeout(() => {
    const inp = $('#cmdIn');
    if (inp) inp.focus();
  }, 20);
}

function renderCmdList() {
  if (!cmdItems.length) return '<div class="muted" style="padding:16px;text-align:center">نتیجه‌ای پیدا نشد</div>';
  return cmdItems
    .map(
      (it, idx) => `<button type="button" class="cmd-it${idx === cmdSel ? ' on' : ''}" data-act="cmdRun" data-idx="${idx}">
      <div><b>${esc(it.label)}</b><small class="muted">${esc(it.sub)}</small></div>
      ${it.kbd ? `<kbd>${esc(it.kbd)}</kbd>` : ''}
    </button>`
    )
    .join('');
}

export function handleCmdInput(target) {
  if (!target || target.id !== 'cmdIn') return false;
  cmdQ = target.value;
  cmdItems = buildCmdItems(cmdQ);
  cmdSel = 0;
  const list = $('#cmdList');
  if (list) list.innerHTML = renderCmdList();
  return true;
}

export function runCmdIndex(idx, deps) {
  const it = cmdItems[idx];
  const dlg = $('#cmdDlg');
  if (dlg && dlg.open) dlg.close();
  if (!it) return;
  const { render, openEditor, openSettings, openWizard, toggleZen, applyLook, ensure } = deps;
  if (it.type === 'nav') {
    if (it.id === 'projects') {
      S.view = 'plan';
      S.ptab = 'projects';
    } else if (it.id === 'logbook') {
      S.view = 'plan';
      S.ptab = 'logbook';
    } else {
      S.view = it.id;
      if (it.id === 'day') S.cur = today();
    }
    render();
    return;
  }
  if (it.type === 'task') {
    S.cur = it.date;
    S.view = 'day';
    ensure([S.cur]).then(render);
    return;
  }
  if (it.id === 'newTask') {
    S.view = 'day';
    render();
    setTimeout(() => {
      const qa = $('#qa');
      if (qa) qa.focus();
      else openEditor(null, S.cur);
    }, 40);
  } else if (it.id === 'nextTask') openNextTask();
  else if (it.id === 'toggleZen') toggleZen();
  else if (it.id === 'wizDay') openWizard('day');
  else if (it.id === 'wizWeek') openWizard('weekly');
  else if (it.id === 'openSet') openSettings();
  else if (it.id === 'toggleTheme') {
    S.settings.theme = S.settings.theme === 'dark' ? 'light' : 'dark';
    markDirty('settings');
    applyLook();
  }
}

export function handleCmdKey(e, deps) {
  const dlg = $('#cmdDlg');
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (dlg && dlg.open) dlg.close();
    else openCmd();
    return true;
  }
  if (!dlg || !dlg.open) return false;
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    cmdSel = (cmdSel + 1) % Math.max(1, cmdItems.length);
    const list = $('#cmdList');
    if (list) list.innerHTML = renderCmdList();
    return true;
  }
  if (e.key === 'ArrowUp') {
    e.preventDefault();
    cmdSel = (cmdSel - 1 + Math.max(1, cmdItems.length)) % Math.max(1, cmdItems.length);
    const list = $('#cmdList');
    if (list) list.innerHTML = renderCmdList();
    return true;
  }
  if (e.key === 'Enter') {
    e.preventDefault();
    runCmdIndex(cmdSel, deps);
    return true;
  }
  return false;
}

/* ---------- 5. Inline Quick Edit Popover on Task Chips ---------- */
let inCtx = null;

export function closeInlineEdit() {
  const pop = $('#inlinePop');
  if (pop) {
    pop.hidden = true;
    pop.innerHTML = '';
  }
  inCtx = null;
}

export function openInlineEdit(mode, el, id, date) {
  const pop = $('#inlinePop');
  if (!pop) return;
  const t = findTask(id, date);
  if (!t) return;
  inCtx = { mode, id, date };

  if (mode === 'energy') {
    pop.innerHTML = `<div class="inpop-h">سطح انرژی</div>
      <div class="qpop-row">
        <button type="button" class="qopt${!t.energy ? ' on' : ''}" data-act="inSetEnergy" data-v="">خالی</button>
        ${Object.entries(ENERGY)
          .map(([k, [lbl, col]]) => `<button type="button" class="qopt${t.energy === k ? ' on' : ''}" data-act="inSetEnergy" data-v="${k}"><i class="dot" style="background:${col}"></i>${lbl}</button>`)
          .join('')}
      </div>`;
  } else if (mode === 'time') {
    const presets = ['08:00', '10:00', '14:00', '16:00', '18:00', '20:00', '21:00'];
    pop.innerHTML = `<div class="inpop-h">تغییر سریع ساعت</div>
      <div class="qpop-row">
        <button type="button" class="qopt${!t.start ? ' on' : ''}" data-act="inSetTime" data-v="">بدون ساعت</button>
        ${presets.map((tm) => `<button type="button" class="qopt num${t.start === tm ? ' on' : ''}" data-act="inSetTime" data-v="${tm}">${fmtT(tm)}</button>`).join('')}
        <input type="time" id="inTimeCustom" class="qmini-in ltr" value="${esc(t.start || '')}" aria-label="ساعت دلخواه">
      </div>`;
  }

  const r = el.getBoundingClientRect();
  pop.hidden = false;
  const pw = Math.min(280, window.innerWidth - 20);
  pop.style.width = pw + 'px';
  const left = Math.max(10, Math.min(window.innerWidth - pw - 10, r.left));
  const top = Math.min(window.innerHeight - 150, r.bottom + 6);
  pop.style.left = left + 'px';
  pop.style.top = top + 'px';
}

export function handleInlineAction(act, el, { render, toast }) {
  if (!inCtx) return false;
  const t = findTask(inCtx.id, inCtx.date);
  if (!t) {
    closeInlineEdit();
    return false;
  }
  if (act === 'inSetEnergy') {
    t.energy = el.dataset.v || '';
    t.updatedAt = Date.now();
    markDirty(bkey(inCtx.date));
    closeInlineEdit();
    haptic(10);
    render();
    toast('سطح کار به‌روز شد');
    return true;
  }
  if (act === 'inSetTime') {
    const v = el.dataset.v || '';
    t.start = v;
    if (!v) t.end = '';
    else if (t.est) t.end = minToTime(Math.min(23 * 60 + 59, toMin(v) + t.est));
    t.updatedAt = Date.now();
    markDirty(bkey(inCtx.date));
    closeInlineEdit();
    haptic(10);
    render();
    toast(v ? `ساعت روی ${fmtT(v)} تنظیم شد` : 'ساعت کار پاک شد');
    return true;
  }
  return false;
}

export function handleInlineTimeChange(target, { render, toast }) {
  if (!inCtx || !target || target.id !== 'inTimeCustom') return false;
  const t = findTask(inCtx.id, inCtx.date);
  if (!t) return false;
  t.start = target.value || '';
  if (!t.start) t.end = '';
  else if (t.est) t.end = minToTime(Math.min(23 * 60 + 59, toMin(t.start) + t.est));
  t.updatedAt = Date.now();
  markDirty(bkey(inCtx.date));
  closeInlineEdit();
  render();
  toast('ساعت کار به‌روز شد');
  return true;
}

/* ---------- 6. Mobile Touch Swipe Gestures on .task ---------- */
export function initSwipeGestures({ toggleTask, moveTask, render, toast }) {
  let startX = 0;
  let startY = 0;
  let dx = 0;
  let activeRow = null;
  let locked = false;

  document.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 1) return;
      const row = e.target.closest('.task[data-id][data-date]');
      if (!row || e.target.closest('button, input, a')) return;
      activeRow = row;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      dx = 0;
      locked = false;
    },
    { passive: true }
  );

  document.addEventListener(
    'touchmove',
    (e) => {
      if (!activeRow) return;
      const cx = e.touches[0].clientX;
      const cy = e.touches[0].clientY;
      const adx = cx - startX;
      const ady = cy - startY;
      if (!locked) {
        if (Math.abs(ady) > Math.abs(adx) && Math.abs(ady) > 10) {
          activeRow = null;
          return;
        }
        if (Math.abs(adx) > 12) locked = true;
        else return;
      }
      dx = Math.max(-110, Math.min(110, adx));
      activeRow.style.transition = 'none';
      activeRow.style.transform = `translateX(${dx}px)`;
      activeRow.classList.toggle('sw-done', dx > 55);
      activeRow.classList.toggle('sw-tom', dx < -55);
    },
    { passive: true }
  );

  document.addEventListener('touchend', () => {
    if (!activeRow) return;
    const row = activeRow;
    const id = row.dataset.id;
    const date = row.dataset.date;
    row.style.transition = 'transform .18s ease';
    row.style.transform = '';
    row.classList.remove('sw-done', 'sw-tom');
    activeRow = null;

    if (dx > 72 && id && date) {
      haptic(18);
      toggleTask(id, date);
      render();
    } else if (dx < -72 && id && date && !id.includes(':')) {
      haptic(14);
      const tom = addD(date, 1);
      moveTask(id, date, tom);
      render();
      toast('به فردا منتقل شد', () => {
        moveTask(id, tom, date);
        render();
      });
    }
    dx = 0;
  });
}

/* ---------- 7. Timeline Drag-to-Schedule, Drag-to-Resize, & Reorder ---------- */
export function initDragAndResize({ render, toast }) {
  let dragTask = null;

  document.addEventListener('dragstart', (e) => {
    const row = e.target.closest('.task[data-untimed="1"]');
    if (!row) return;
    dragTask = { id: row.dataset.id, date: row.dataset.date };
    row.classList.add('dragging');
    try {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', row.dataset.id);
    } catch {}
  });

  document.addEventListener('dragend', () => {
    document.querySelectorAll('.dragging, .drag-over').forEach((el) => el.classList.remove('dragging', 'drag-over'));
    dragTask = null;
  });

  document.addEventListener('dragover', (e) => {
    if (!dragTask) return;
    const tl = e.target.closest('#tl');
    const row = e.target.closest('.task[data-untimed="1"]');
    if (tl || (row && row.dataset.id !== dragTask.id)) {
      e.preventDefault();
      if (row) row.classList.add('drag-over');
      if (tl) tl.classList.add('drag-over');
    }
  });

  document.addEventListener('dragleave', (e) => {
    const row = e.target.closest('.task[data-untimed="1"]');
    if (row) row.classList.remove('drag-over');
    const tl = e.target.closest('#tl');
    if (tl && !tl.contains(e.relatedTarget)) tl.classList.remove('drag-over');
  });

  document.addEventListener('drop', (e) => {
    if (!dragTask) return;
    const tl = e.target.closest('#tl');
    if (tl) {
      e.preventDefault();
      tl.classList.remove('drag-over');
      const inner = tl.querySelector('.tl-inner');
      if (!inner) return;
      const rect = inner.getBoundingClientRect();
      const y = Math.max(0, e.clientY - rect.top);
      const H = 44;
      const fromMin = S.settings.hours.from * 60;
      const rawMin = fromMin + (y / H) * 60;
      const snapped = Math.round(rawMin / 15) * 15;
      const clamped = Math.max(fromMin, Math.min(S.settings.hours.to * 60 - 15, snapped));
      const t = findTask(dragTask.id, dragTask.date);
      if (t) {
        const dur = t.est || 45;
        t.start = minToTime(clamped);
        t.end = minToTime(Math.min(23 * 60 + 59, clamped + dur));
        t.updatedAt = Date.now();
        markDirty(bkey(dragTask.date));
        render();
        toast(`در ساعت ${fmtT(t.start)} زمان‌بندی شد`);
      }
      dragTask = null;
      return;
    }

    const targetRow = e.target.closest('.task[data-untimed="1"]');
    if (targetRow && targetRow.dataset.id !== dragTask.id && targetRow.dataset.date === dragTask.date) {
      e.preventDefault();
      targetRow.classList.remove('drag-over');
      const b = B(dragTask.date);
      const untimed = b.tasks.filter((x) => x.date === dragTask.date && !x.start);
      untimed.sort((a, z) => (a.order ?? 999999) - (z.order ?? 999999) || (a.created || 0) - (z.created || 0));
      const fromIdx = untimed.findIndex((x) => x.id === dragTask.id);
      const toIdx = untimed.findIndex((x) => x.id === targetRow.dataset.id);
      if (fromIdx >= 0 && toIdx >= 0) {
        const [moved] = untimed.splice(fromIdx, 1);
        untimed.splice(toIdx, 0, moved);
        untimed.forEach((x, i) => {
          x.order = i + 1;
          x.updatedAt = Date.now();
        });
        markDirty(bkey(dragTask.date));
        render();
      }
      dragTask = null;
    }
  });

  // Pointer-based drag-to-resize on timeline blocks (.tl-res)
  let resState = null;
  document.addEventListener('pointerdown', (e) => {
    const h = e.target.closest('.tl-res');
    if (!h) return;
    const blk = h.closest('.tl-b[data-id][data-date]');
    if (!blk || blk.dataset.id.includes(':')) return;
    e.preventDefault();
    e.stopPropagation();
    const t = findTask(blk.dataset.id, blk.dataset.date);
    if (!t || !t.start) return;
    const sMin = toMin(t.start);
    const eMin = t.end ? toMin(t.end) : sMin + (t.est || 30);
    resState = { blk, t, date: blk.dataset.date, startY: e.clientY, sMin, origDur: Math.max(15, eMin - sMin) };
    blk.classList.add('resizing');
    try {
      h.setPointerCapture(e.pointerId);
    } catch {}
  });

  document.addEventListener('pointermove', (e) => {
    if (!resState) return;
    const H = 44;
    const deltaMin = ((e.clientY - resState.startY) / H) * 60;
    const newDur = Math.max(15, Math.min(480, Math.round((resState.origDur + deltaMin) / 15) * 15));
    resState.newDur = newDur;
    resState.blk.style.height = Math.max(20, (newDur / 60) * H - 2) + 'px';
  });

  document.addEventListener('pointerup', () => {
    if (!resState) return;
    const { blk, t, date, sMin, newDur } = resState;
    blk.classList.remove('resizing');
    resState = null;
    if (newDur) {
      t.est = newDur;
      t.end = minToTime(Math.min(23 * 60 + 59, sMin + newDur));
      t.updatedAt = Date.now();
      markDirty(bkey(date));
      haptic(10);
      render();
      toast(`مدت زمان به ${fmtMin(newDur)} تغییر کرد`);
    }
  });
}


/* ---------- 8. Micro-Confetti Celebration (v3.6) ---------- */
export function burstConfetti() {
  try {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (!document.body || typeof document.createElement !== 'function') return;
    const host = document.createElement('div');
    host.className = 'confetti-host';
    const colors = ['#52D0BF', '#2F6FDB', '#F2B45A', '#F28DB4', '#7FD08B', '#8F9CFF'];
    for (let i = 0; i < 24; i++) {
      const p = document.createElement('i');
      p.className = 'confetti-p';
      const angle = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.35;
      const dist = 70 + Math.random() * 110;
      p.style.setProperty('--dx', Math.round(Math.cos(angle) * dist) + 'px');
      p.style.setProperty('--dy', Math.round(Math.sin(angle) * dist - 40) + 'px');
      p.style.setProperty('--rot', Math.round((Math.random() - 0.5) * 540) + 'deg');
      p.style.setProperty('--c', colors[i % colors.length]);
      p.style.setProperty('--dl', (Math.random() * 0.14).toFixed(2) + 's');
      host.appendChild(p);
    }
    document.body.appendChild(host);
    setTimeout(() => host.remove(), 1450);
  } catch {}
}
