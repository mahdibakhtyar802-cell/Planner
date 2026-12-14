import { $, addD, esc, fa, fmtMin, fmtT, jlabel, minToTime, today, toMin } from '../core/date.js';
import { parseQuick, renderQuickPreview } from '../core/quick-parse.js';
import { catOf, ENERGY, S } from '../core/state.js';
import { I } from './icons.js';
import { RECUR_OPTS, recurLabel } from '../features/ux.js';

const DUR_PRESETS = [15, 30, 45, 60, 90, 120];
const TIME_PRESETS = ['08:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00', '21:00'];

const Q = {
  title: '',
  dateMode: 'cur', // 'cur' | 'custom' | 'inbox'
  date: '',
  start: '',
  est: 0,
  energy: '', // '' | 'low' | 'mid' | 'high'
  prio: 1, // 0 | 1 | 2
  cat: '', // '' means default/parsed
  recur: '',
  projId: '',
  panel: '' // '' | 'date' | 'time' | 'dur' | 'level' | 'cat' | 'recur' | 'proj'
};

export function resetComposer() {
  Q.title = '';
  Q.dateMode = 'cur';
  Q.date = '';
  Q.start = '';
  Q.est = 0;
  Q.energy = '';
  Q.prio = 1;
  Q.cat = '';
  Q.recur = '';
  Q.projId = '';
  Q.panel = '';
}

function effectiveDate(curDate) {
  if (Q.dateMode === 'inbox') return '';
  if (Q.dateMode === 'custom' && Q.date) return Q.date;
  return curDate || S.cur;
}

function datePillLabel(curDate) {
  if (Q.dateMode === 'inbox') return 'صندوق (بی‌تاریخ)';
  const d = effectiveDate(curDate);
  const t0 = today();
  if (d === t0) return 'امروز';
  if (d === addD(t0, 1)) return 'فردا';
  if (d === addD(t0, 2)) return 'پس‌فردا';
  return jlabel(d);
}

function levelPillHtml() {
  const parts = [];
  if (Q.energy && ENERGY[Q.energy]) {
    parts.push(`<i class="dot" style="background:${ENERGY[Q.energy][1]}"></i>${ENERGY[Q.energy][0]}`);
  }
  if (Q.prio === 2) parts.push('<span class="qbadge-hi">مهم</span>');
  else if (Q.prio === 0) parts.push('کم‌اهمیت');
  return parts.length ? parts.join(' · ') : 'سطح کار';
}

function panelHtml(curDate) {
  if (!Q.panel) return '';
  const t0 = today();
  const tom = addD(t0, 1);
  const day2 = addD(t0, 2);
  const effD = effectiveDate(curDate);

  if (Q.panel === 'date') {
    return `<div class="qpop" role="region" aria-label="انتخاب تاریخ">
      <div class="qpop-row">
        <button type="button" class="qopt${Q.dateMode !== 'inbox' && effD === t0 ? ' on' : ''}" data-act="qSetDate" data-v="${t0}">امروز</button>
        <button type="button" class="qopt${Q.dateMode !== 'inbox' && effD === tom ? ' on' : ''}" data-act="qSetDate" data-v="${tom}">فردا</button>
        <button type="button" class="qopt${Q.dateMode !== 'inbox' && effD === day2 ? ' on' : ''}" data-act="qSetDate" data-v="${day2}">پس‌فردا</button>
        <button type="button" class="qopt${Q.dateMode === 'inbox' ? ' on' : ''}" data-act="qSetDate" data-v="inbox">بی‌تاریخ (صندوق)</button>
        <label class="qdate-pick">
          <span>تاریخ دلخواه</span>
          <input type="date" id="qDateIn" value="${esc(effD || t0)}" aria-label="تاریخ دلخواه">
        </label>
      </div>
    </div>`;
  }

  if (Q.panel === 'time') {
    return `<div class="qpop" role="region" aria-label="انتخاب ساعت شروع">
      <div class="qpop-row">
        <button type="button" class="qopt${!Q.start ? ' on' : ''}" data-act="qSetTime" data-v="">بدون ساعت</button>
        ${TIME_PRESETS.map(
          (tm) => `<button type="button" class="qopt num${Q.start === tm ? ' on' : ''}" data-act="qSetTime" data-v="${tm}">${fmtT(tm)}</button>`
        ).join('')}
        <input type="time" id="qTimeIn" class="qmini-in ltr" value="${esc(Q.start)}" aria-label="ساعت دلخواه">
      </div>
    </div>`;
  }

  if (Q.panel === 'dur') {
    return `<div class="qpop" role="region" aria-label="انتخاب مدت زمان انجام">
      <div class="qpop-row">
        <button type="button" class="qopt${!Q.est ? ' on' : ''}" data-act="qSetDur" data-v="0">نامشخص</button>
        ${DUR_PRESETS.map(
          (m) => `<button type="button" class="qopt num${Q.est === m ? ' on' : ''}" data-act="qSetDur" data-v="${m}">${fmtMin(m)}</button>`
        ).join('')}
        <label class="qdur-custom">
          <input type="number" id="qDurIn" class="qmini-in num" min="0" max="600" placeholder="دقیقه" value="${Q.est ? esc(Q.est) : ''}" aria-label="مدت زمان به دقیقه">
          <span>دقیقه</span>
        </label>
      </div>
    </div>`;
  }

  if (Q.panel === 'level') {
    return `<div class="qpop" role="region" aria-label="تعیین سطح کار">
      <div class="qpop-grp">
        <span class="qpop-lbl">انرژی / سختی:</span>
        <div class="qpop-row">
          <button type="button" class="qopt${!Q.energy ? ' on' : ''}" data-act="qSetEnergy" data-v="">خالی</button>
          ${Object.entries(ENERGY)
            .map(
              ([k, [lbl, col]]) =>
                `<button type="button" class="qopt${Q.energy === k ? ' on' : ''}" data-act="qSetEnergy" data-v="${k}"><i class="dot" style="background:${col}"></i>${lbl}</button>`
            )
            .join('')}
        </div>
      </div>
      <div class="qpop-grp">
        <span class="qpop-lbl">اولویت:</span>
        <div class="qpop-row">
          <button type="button" class="qopt${Q.prio === 1 ? ' on' : ''}" data-act="qSetPrio" data-v="1">معمولی</button>
          <button type="button" class="qopt${Q.prio === 2 ? ' on' : ''}" data-act="qSetPrio" data-v="2">مهم (!)</button>
          <button type="button" class="qopt${Q.prio === 0 ? ' on' : ''}" data-act="qSetPrio" data-v="0">کم‌اهمیت</button>
        </div>
      </div>
    </div>`;
  }

  if (Q.panel === 'cat') {
    return `<div class="qpop" role="region" aria-label="انتخاب دسته‌بندی">
      <div class="qpop-row">
        <button type="button" class="qopt${!Q.cat ? ' on' : ''}" data-act="qSetCat" data-v="">پیش‌فرض</button>
        ${S.settings.cats
          .map(
            (c) =>
              `<button type="button" class="qopt${Q.cat === c.id ? ' on' : ''}" data-act="qSetCat" data-v="${esc(c.id)}"><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</button>`
          )
          .join('')}
      </div>
    </div>`;
  }
  if (Q.panel === 'recur') {
    return `<div class="qpop" role="region" aria-label="تکرار هوشمند کار">
      <div class="qpop-row">
        ${RECUR_OPTS.map(([k, lbl]) => `<button type="button" class="qopt${Q.recur === k ? ' on' : ''}" data-act="qSetRecur" data-v="${k}">${lbl}</button>`).join('')}
      </div>
    </div>`;
  }
  if (Q.panel === 'proj') {
    const projs = S.D.goals?.projects || [];
    return `<div class="qpop" role="region" aria-label="انتخاب پروژه">
      <div class="qpop-row">
        <button type="button" class="qopt${!Q.projId ? ' on' : ''}" data-act="qSetProj" data-v="">بدون پروژه</button>
        ${projs.map((p) => `<button type="button" class="qopt${Q.projId === p.id ? ' on' : ''}" data-act="qSetProj" data-v="${esc(p.id)}"><i class="dot" style="background:${esc(p.color || '#2F6FDB')}"></i>${esc(p.name)}</button>`).join('')}
      </div>
    </div>`;
  }
  return '';
}

export function composerInnerHtml(curDate) {
  const hasDateCustom = Q.dateMode !== 'cur';
  const hasLevel = !!(Q.energy || Q.prio !== 1);
  const catObj = Q.cat ? catOf(Q.cat) : null;
  const projs = S.D.goals?.projects || [];
  const projObj = Q.projId ? projs.find((p) => p.id === Q.projId) : null;
  const hasAny = hasDateCustom || !!Q.start || !!Q.est || hasLevel || !!Q.cat || !!Q.recur || !!Q.projId;

  const timeLabel = Q.start
    ? Q.est
      ? `${fmtT(Q.start)}–${fmtT(minToTime(Math.min(23 * 60 + 59, toMin(Q.start) + Q.est)))}`
      : fmtT(Q.start)
    : 'ساعت';

  return `<form class="qadd" id="qform" autocomplete="off">
      <input id="qa" value="${esc(Q.title)}" placeholder="اسم کار جدید… (بقیه فیلدها کاملاً اختیاری‌اند)" aria-label="افزودن کار جدید">
      <button class="btn pri" type="submit">${I.plus}افزودن</button>
    </form>
    <div class="qbar" role="toolbar" aria-label="فیلدهای اختیاری کار">
      <button type="button" class="qpill${hasDateCustom ? ' set' : ''}${Q.panel === 'date' ? ' open' : ''}" data-act="qPanel" data-p="date">
        ${I.cal}<span>${esc(datePillLabel(curDate))}</span>
      </button>
      <button type="button" class="qpill num${Q.start ? ' set' : ''}${Q.panel === 'time' ? ' open' : ''}" data-act="qPanel" data-p="time">
        ${I.clock}<span>${timeLabel}</span>
      </button>
      <button type="button" class="qpill num${Q.est ? ' set' : ''}${Q.panel === 'dur' ? ' open' : ''}" data-act="qPanel" data-p="dur">
        <span>${Q.est ? fmtMin(Q.est) : 'مدت زمان'}</span>
      </button>
      <button type="button" class="qpill${hasLevel ? ' set' : ''}${Q.panel === 'level' ? ' open' : ''}" data-act="qPanel" data-p="level">
        <span>${levelPillHtml()}</span>
      </button>
      <button type="button" class="qpill${catObj ? ' set' : ''}${Q.panel === 'cat' ? ' open' : ''}" data-act="qPanel" data-p="cat">
        ${catObj ? `<i class="dot" style="background:${catObj.color}"></i><span>${esc(catObj.name)}</span>` : '<span>دسته</span>'}
      </button>
      <button type="button" class="qpill${Q.recur ? ' set' : ''}${Q.panel === 'recur' ? ' open' : ''}" data-act="qPanel" data-p="recur">
        <span>${Q.recur ? '↻ ' + esc(recurLabel(Q.recur)) : 'تکرار'}</span>
      </button>
      ${
        projs.length
          ? `<button type="button" class="qpill${projObj ? ' set' : ''}${Q.panel === 'proj' ? ' open' : ''}" data-act="qPanel" data-p="proj">
              ${projObj ? `<i class="dot" style="background:${esc(projObj.color || '#2F6FDB')}"></i><span>${esc(projObj.name)}</span>` : '<span>پروژه</span>'}
            </button>`
          : ''
      }
      ${hasAny ? '<button type="button" class="qpill ghost" data-act="qReset" title="پاک کردن فیلدهای انتخاب‌شده">پاک‌کردن</button>' : ''}
    </div>
    ${panelHtml(curDate)}
    <div id="qprev">${Q.title ? renderQuickPreview(Q.title, effectiveDate(curDate) || curDate) : ''}</div>`;
}

export function composerHtml(curDate) {
  return `<div class="qcard" id="qcardWrap">${composerInnerHtml(curDate)}</div>`;
}

export function refreshComposer(curDate) {
  const wrap = $('#qcardWrap');
  if (!wrap) return;
  const activeId = document.activeElement && document.activeElement.id;
  wrap.innerHTML = composerInnerHtml(curDate || S.cur);
  if (activeId === 'qa') {
    const inp = $('#qa');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  }
}

export function handleComposerAction(act, el) {
  if (act === 'qPanel') {
    const p = el.dataset.p || '';
    Q.panel = Q.panel === p ? '' : p;
    refreshComposer(S.cur);
    return true;
  }
  if (act === 'qSetDate') {
    const v = el.dataset.v || '';
    if (v === 'inbox') {
      Q.dateMode = 'inbox';
      Q.date = '';
    } else if (v === S.cur) {
      Q.dateMode = 'cur';
      Q.date = '';
    } else {
      Q.dateMode = 'custom';
      Q.date = v;
    }
    Q.panel = '';
    refreshComposer(S.cur);
    return true;
  }
  if (act === 'qSetTime') {
    Q.start = el.dataset.v || '';
    Q.panel = '';
    refreshComposer(S.cur);
    return true;
  }
  if (act === 'qSetDur') {
    Q.est = Math.max(0, +el.dataset.v || 0);
    Q.panel = '';
    refreshComposer(S.cur);
    return true;
  }
  if (act === 'qSetEnergy') {
    Q.energy = el.dataset.v || '';
    refreshComposer(S.cur);
    return true;
  }
  if (act === 'qSetPrio') {
    Q.prio = +el.dataset.v;
    refreshComposer(S.cur);
    return true;
  }
  if (act === 'qSetCat') {
    Q.cat = el.dataset.v || '';
    Q.panel = '';
    refreshComposer(S.cur);
    return true;
  }
  if (act === 'qSetRecur') {
    Q.recur = el.dataset.v || '';
    Q.panel = '';
    refreshComposer(S.cur);
    return true;
  }
  if (act === 'qSetProj') {
    Q.projId = el.dataset.v || '';
    Q.panel = '';
    refreshComposer(S.cur);
    return true;
  }
  if (act === 'qReset') {
    const savedTitle = Q.title;
    resetComposer();
    Q.title = savedTitle;
    refreshComposer(S.cur);
    return true;
  }
  return false;
}

export function handleComposerInput(target) {
  if (!target) return false;
  if (target.id === 'qa') {
    Q.title = target.value;
    const prev = $('#qprev');
    if (prev) prev.innerHTML = renderQuickPreview(target.value, effectiveDate(S.cur) || S.cur);
    return true;
  }
  if (target.id === 'qDateIn') {
    if (target.value) {
      Q.dateMode = target.value === S.cur ? 'cur' : 'custom';
      Q.date = target.value === S.cur ? '' : target.value;
      Q.panel = '';
      refreshComposer(S.cur);
    }
    return true;
  }
  if (target.id === 'qTimeIn') {
    Q.start = target.value || '';
    refreshComposer(S.cur);
    return true;
  }
  if (target.id === 'qDurIn') {
    Q.est = target.value ? Math.max(0, Math.min(600, +target.value || 0)) : 0;
    const durBtn = $('#qcardWrap .qpill[data-p="dur"] span');
    if (durBtn) durBtn.textContent = Q.est ? fmtMin(Q.est) : 'مدت زمان';
    const pill = $('#qcardWrap .qpill[data-p="dur"]');
    if (pill) pill.classList.toggle('set', !!Q.est);
    return true;
  }
  return false;
}

export function consumeComposer(curDate) {
  const inp = $('#qa');
  const raw = ((inp && inp.value) || Q.title || '').trim();
  if (!raw) return null;

  const baseDate = effectiveDate(curDate) || curDate;
  const parsed = parseQuick(raw, baseDate);
  const o = { ...parsed.o };
  if (!o.title) return null;

  let toInbox = parsed.toInbox || Q.dateMode === 'inbox';
  let d = parsed.d || baseDate;
  if (Q.dateMode === 'custom' && Q.date) {
    d = Q.date;
    toInbox = false;
  }

  if (Q.start) o.start = Q.start;
  if (Q.est) o.est = Q.est;
  if (o.start && o.est && !o.end) {
    o.end = minToTime(Math.min(23 * 60 + 59, toMin(o.start) + o.est));
  }
  if (Q.energy) o.energy = Q.energy;
  if (Q.prio !== 1) o.prio = Q.prio;
  if (Q.cat) o.cat = Q.cat;
  if (Q.recur) o.recur = Q.recur;
  if (Q.projId) o.projId = Q.projId;

  resetComposer();
  return { d, o, toInbox };
}
