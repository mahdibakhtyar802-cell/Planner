import { $, bkey, esc, fa, fmtMin, pad, rid, today } from '../core/date.js';
import { B, findTask, itemsOn, S } from '../core/state.js';
import { lsGet, lsSet, markDirty } from '../core/storage.js';
import { I } from '../ui/icons.js';

export const PM = Object.assign(
  { mode: 'work', run: false, end: 0, left: 0, count: 0, date: today(), task: '', tdate: '', subj: '' },
  lsGet('pomo') || {}
);

let hooks = { render: () => {}, toast: () => {}, sysNotify: () => {}, onPaint: () => {} };
let actx = null;

export function setPomoHooks(h) {
  hooks = { ...hooks, ...h };
}

export const pDur = (m) => (S.settings.pomo[m] || 25) * 60;
export const pLeft = () => (PM.run ? Math.max(0, Math.round((PM.end - Date.now()) / 1000)) : PM.left);
export const fmtS = (s) => fa(pad(Math.floor(s / 60))) + ':' + fa(pad(s % 60));

export function ensurePomoDate() {
  const t0 = today();
  if (PM.date !== t0) {
    PM.date = t0;
    PM.count = 0;
    pSave();
  }
}

export function pSave() {
  lsSet('pomo', PM);
}

export function initPomo() {
  ensurePomoDate();
  if (!PM.left) PM.left = pDur(PM.mode);
  if (PM.run && pLeft() <= 0) {
    PM.run = false;
    PM.left = pDur(PM.mode);
    pSave();
  }
  setInterval(() => {
    if (PM.run) {
      if (pLeft() <= 0) pFinish();
      else pomoPaint();
    }
  }, 500);
}

export function beep(force) {
  if (!force && !S.settings.pomo.sound) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35, 0.7].forEach((o) => {
      const os = actx.createOscillator();
      const g = actx.createGain();
      os.frequency.value = 880;
      os.connect(g);
      g.connect(actx.destination);
      g.gain.setValueAtTime(0.0001, actx.currentTime + o);
      g.gain.exponentialRampToValueAtTime(0.25, actx.currentTime + o + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + o + 0.28);
      os.start(actx.currentTime + o);
      os.stop(actx.currentTime + o + 0.3);
    });
  } catch {}
}

export function unlockAudio() {
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    actx.resume && actx.resume();
  } catch {}
}

export function pSet(mode) {
  PM.mode = mode;
  PM.run = false;
  PM.left = pDur(mode);
  pSave();
  hooks.render();
}

export function startFocusOn(taskId, taskDate) {
  unlockAudio();
  if (taskId && !taskId.includes(':')) {
    PM.task = taskId;
    PM.tdate = taskDate;
  } else {
    PM.task = '';
  }
  PM.mode = 'work';
  PM.left = pDur('work');
  PM.run = true;
  PM.end = Date.now() + PM.left * 1000;
  pSave();
}

export function pFinish() {
  ensurePomoDate();
  const wasWork = PM.mode === 'work';
  beep();
  if (document.hidden) {
    hooks.sysNotify(
      wasWork ? 'جلسه‌ی تمرکز تمام شد' : 'استراحت تمام شد',
      wasWork ? 'وقت استراحت است.' : 'آماده‌ی جلسه‌ی بعد؟',
      'pomo'
    );
  }
  if (wasWork) {
    const d = today();
    const min = S.settings.pomo.work;
    let cat = 'none';
    let taskTitle = '';
    if (PM.task) {
      const t = findTask(PM.task, PM.tdate || d);
      if (t) {
        t.spent = (t.spent || 0) + min;
        cat = t.cat;
        taskTitle = t.title;
        markDirty(bkey(t.date));
      }
    }
    const f = B(d).focus[d] || (B(d).focus[d] = {});
    f[cat] = (f[cat] || 0) + min;

    // Auto-log to Study sessions if a study subject is linked!
    if (PM.subj && S.D.study.subjects.some((s) => s.id === PM.subj)) {
      const stArr = B(d).st[d] || (B(d).st[d] = []);
      stArr.push({
        id: rid(),
        subj: PM.subj,
        topic: taskTitle || 'تمرکز پومودورو',
        min,
        n: 0,
        c: 0,
        w: 0,
        note: 'ثبت خودکار از تایمر تمرکز'
      });
    }

    markDirty(bkey(d));
    PM.count++;
    hooks.toast(PM.subj ? 'جلسه‌ی تمرکز و مطالعه ثبت شد. وقت استراحت!' : 'یک جلسه‌ی تمرکز ثبت شد. وقت استراحت!');
  } else {
    hooks.toast('استراحت تمام شد. آماده‌ی جلسه‌ی بعد؟');
  }
  const next = wasWork ? (PM.count % S.settings.pomo.every === 0 ? 'long' : 'short') : 'work';
  PM.mode = next;
  PM.left = pDur(next);
  if (S.settings.pomo.auto) {
    PM.run = true;
    PM.end = Date.now() + PM.left * 1000;
  } else {
    PM.run = false;
  }
  pSave();
  hooks.render();
}

export function pomoCard() {
  ensurePomoDate();
  const d = today();
  const opts = itemsOn(d).filter((x) => !x.done && x.kind === 't');
  const subjs = S.D.study.subjects || [];
  const n = Object.values(B(d).focus[d] || {}).reduce((a, b) => a + b, 0);
  const c = 2 * Math.PI * 48;
  return `<section class="card pomo" id="pomo">
    <h3>تایمر تمرکز<span class="sp num" id="pcount">${fa(PM.count)} جلسه، امروز ${fmtMin(n)}</span></h3>
    <div class="modes">${[
      ['work', 'کار'],
      ['short', 'استراحت کوتاه'],
      ['long', 'استراحت بلند']
    ]
      .map(([k, l]) => `<button data-act="pmode" data-m="${k}" aria-pressed="${PM.mode === k}">${l}</button>`)
      .join('')}</div>
    <div class="pwrap">
      <div class="pring">
        <svg viewBox="0 0 112 112" aria-hidden="true">
          <circle class="bgc" cx="56" cy="56" r="48"/>
          <circle class="fgc" id="pring" cx="56" cy="56" r="48" stroke-dasharray="${c}" stroke-dashoffset="0"/>
        </svg>
        <div class="ptime num" id="ptime">${fmtS(pLeft())}</div>
      </div>
      <div class="pside">
        <select id="ptask" aria-label="کار در حال تمرکز">
          <option value="">بدون کار مشخص</option>
          ${opts.map((o) => `<option value="${o.id}" ${PM.task === o.id ? 'selected' : ''}>${esc(o.title)}</option>`).join('')}
        </select>
        ${
          subjs.length
            ? `<select id="psubj" aria-label="ثبت خودکار در درس مطالعه">
                <option value="">ثبت در مطالعه: خیر</option>
                ${subjs.map((s) => `<option value="${s.id}" ${PM.subj === s.id ? 'selected' : ''}>درس: ${esc(s.name)}</option>`).join('')}
              </select>`
            : ''
        }
        <div class="pbtns">
          <button class="btn pri" data-act="pstart" id="pbtn">${PM.run ? I.pause + 'توقف' : I.play + 'شروع'}</button>
          <button class="iconbtn" data-act="preset" title="از نو" aria-label="از نو">${I.reset}</button>
          <button class="iconbtn" data-act="pskip" title="رد کردن مرحله" aria-label="رد کردن مرحله">${I.skip}</button>
          <button class="btn sm" data-act="focusOpen" title="حالت تمرکز عمیق تمام‌صفحه">تمام‌صفحه</button>
        </div>
      </div>
    </div>
  </section>`;
}

export function pomoPaint() {
  const l = pLeft();
  const tot = pDur(PM.mode);
  const r = $('#pring');
  if (r) {
    const c = 2 * Math.PI * 48;
    r.style.strokeDashoffset = c * (1 - (tot - l) / tot);
  }
  const t = $('#ptime');
  if (t) t.textContent = fmtS(l);
  const pill = $('#pill');
  if (!pill) return;
  const show = (PM.run || PM.left > 0 && PM.left < tot) && !(S.view === 'day' && S.settings.show.pomo);
  pill.hidden = !show;
  if (show) {
    pill.innerHTML = `<button type="button" class="pill-go" data-act="gofocus"><i class="pill-dot${PM.run ? ' live' : ''}"></i><span>${
      PM.mode === 'work' ? 'تمرکز' : 'استراحت'
    } · ${fmtS(l)}</span></button><button type="button" class="pill-ctl" data-act="pomoTog" aria-label="${PM.run ? 'توقف' : 'ادامه'}">${
      PM.run ? '⏸' : '▶'
    }</button>`;
  }
  hooks.onPaint();
}
