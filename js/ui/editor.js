import { $, addD, bkey, esc, fa, fmtMin, jlabel, minToTime, rid, today, toMin } from '../core/date.js';
import { B, ENERGY, findTask, S, safeUrl } from '../core/state.js';
import { markDirty } from '../core/storage.js';
import { I } from './icons.js';
import { remLabel } from '../features/reminders.js';
import { RECUR_OPTS } from '../features/ux.js';

const DUR_PRESETS = [15, 30, 45, 60, 90, 120];
let ed = null;

export function openEditor(id, date, prefill = null) {
  const dlg = $('#taskDlg');
  if (!dlg) return;
  const targetD = date || S.cur;
  if (id) {
    const t = findTask(id, targetD);
    if (!t) return;
    ed = {
      isNew: false,
      origDate: targetD,
      id: t.id,
      title: t.title || '',
      date: targetD,
      toInbox: false,
      start: t.start || '',
      end: t.end || '',
      est: t.est || '',
      cat: t.cat || 'work',
      prio: t.prio ?? 1,
      energy: t.energy || '',
      url: t.url || '',
      rem: t.rem == null ? '' : String(t.rem),
      subjId: t.subjId || '',
      recur: t.recur || '',
      projId: t.projId || '',
      notes: t.notes || '',
      done: !!t.done,
      spent: t.spent || 0,
      created: t.created || Date.now(),
      subs: (t.subs || []).map((s) => ({ id: s.id || rid(), t: s.t || '', d: !!s.d })),
      newSub: '',
      moreOpen: !!(t.url || t.subjId || (t.rem != null && t.rem !== '') || (t.subs && t.subs.length) || t.notes)
    };
  } else {
    const p = prefill || {};
    ed = {
      isNew: true,
      origDate: p.date || targetD,
      id: rid(),
      title: p.title || '',
      date: p.date || targetD,
      toInbox: !!p.toInbox,
      start: p.start || '',
      end: p.end || '',
      est: p.est || '',
      cat: p.cat || (S.settings.cats[0] && S.settings.cats[0].id) || 'work',
      prio: p.prio ?? 1,
      energy: p.energy || '',
      url: p.url || '',
      rem: p.rem == null ? '' : String(p.rem),
      subjId: p.subjId || '',
      recur: p.recur || '',
      projId: p.projId || '',
      notes: p.notes || '',
      done: false,
      spent: 0,
      created: Date.now(),
      subs: [],
      newSub: '',
      moreOpen: false
    };
  }
  drawEditor();
  if (!dlg.open) dlg.showModal();
  setTimeout(() => {
    const inp = dlg.querySelector('input[name=title]');
    if (inp) inp.focus();
  }, 30);
}

export function drawEditor() {
  const dlg = $('#taskDlg');
  if (!dlg || !ed) return;
  const subjs = S.D.study.subjects || [];
  const projs = S.D.goals?.projects || [];
  const remDef = remLabel(S.settings.remind.before);
  const t0 = today();
  const tom = addD(t0, 1);
  const day2 = addD(t0, 2);

  dlg.innerHTML = `<form id="edForm" class="dlg-body" novalidate>
    <div class="dlg-h">
      <h3>${ed.isNew ? 'کار جدید' : 'ویرایش کار'}</h3>
      <button type="button" class="iconbtn" data-act="editClose" aria-label="بستن">${I.x}</button>
    </div>

    <div class="field">
      <label for="ed-title">اسم کار <small class="muted">(تنها فیلد اجباری)</small></label>
      <input id="ed-title" name="title" value="${esc(ed.title)}" placeholder="مثلاً: تمرین فصل ۳، تماس با استاد..." required>
    </div>

    <div class="field">
      <label>تاریخ انجام <small class="muted">(اختیاری)</small></label>
      <div class="qpop-row">
        <button type="button" class="qopt${!ed.toInbox && ed.date === t0 ? ' on' : ''}" data-act="edDatePreset" data-v="${t0}">امروز</button>
        <button type="button" class="qopt${!ed.toInbox && ed.date === tom ? ' on' : ''}" data-act="edDatePreset" data-v="${tom}">فردا</button>
        <button type="button" class="qopt${!ed.toInbox && ed.date === day2 ? ' on' : ''}" data-act="edDatePreset" data-v="${day2}">پس‌فردا</button>
        ${
          ed.isNew
            ? `<button type="button" class="qopt${ed.toInbox ? ' on' : ''}" data-act="edDatePreset" data-v="inbox">بی‌تاریخ (صندوق)</button>`
            : ''
        }
        <div class="jdate-wrap" style="min-width:130px;flex:1">
          <span class="jdate-lbl">${ed.toInbox ? 'صندوق ورودی' : esc(jlabel(ed.date))}</span>
          <input id="ed-date" type="date" name="date" value="${esc(ed.date)}">
        </div>
      </div>
    </div>

    <div class="row2">
      <div class="field">
        <label for="ed-start">زمان شروع <small class="muted">(اختیاری)</small></label>
        <div class="in-clear">
          <input id="ed-start" type="time" name="start" value="${esc(ed.start)}" class="ltr">
          ${ed.start ? '<button type="button" class="clear-x" data-act="edClear" data-f="start" aria-label="پاک کردن شروع">×</button>' : ''}
        </div>
      </div>
      <div class="field">
        <label for="ed-end">زمان پایان <small class="muted">(اختیاری)</small></label>
        <div class="in-clear">
          <input id="ed-end" type="time" name="end" value="${esc(ed.end)}" class="ltr">
          ${ed.end ? '<button type="button" class="clear-x" data-act="edClear" data-f="end" aria-label="پاک کردن پایان">×</button>' : ''}
        </div>
      </div>
    </div>

    <div class="field">
      <label for="ed-est">مدت زمان انجام <small class="muted">(اختیاری)</small></label>
      <div class="qpop-row">
        <button type="button" class="qopt${!ed.est ? ' on' : ''}" data-act="edDurPreset" data-v="0">خالی</button>
        ${DUR_PRESETS.map(
          (m) => `<button type="button" class="qopt num${+ed.est === m ? ' on' : ''}" data-act="edDurPreset" data-v="${m}">${fmtMin(m)}</button>`
        ).join('')}
        <input id="ed-est" type="number" min="0" max="600" name="est" value="${esc(ed.est)}" placeholder="دقیقه" class="qmini-in num">
      </div>
    </div>

    <div class="field">
      <label>سطح کار (انرژی / سختی) <small class="muted">(اختیاری)</small></label>
      <div class="qpop-row">
        <button type="button" class="qopt${!ed.energy ? ' on' : ''}" data-act="edEnergy" data-v="">خالی</button>
        ${Object.entries(ENERGY)
          .map(
            ([k, [lbl, col]]) =>
              `<button type="button" class="qopt${ed.energy === k ? ' on' : ''}" data-act="edEnergy" data-v="${k}"><i class="dot" style="background:${col}"></i>${lbl}</button>`
          )
          .join('')}
      </div>
    </div>

    <div class="row2">
      <div class="field">
        <label>اولویت</label>
        <div class="qpop-row">
          <button type="button" class="qopt${ed.prio === 1 ? ' on' : ''}" data-act="edPrio" data-v="1">معمولی</button>
          <button type="button" class="qopt${ed.prio === 2 ? ' on' : ''}" data-act="edPrio" data-v="2">مهم (!)</button>
          <button type="button" class="qopt${ed.prio === 0 ? ' on' : ''}" data-act="edPrio" data-v="0">کم‌اهمیت</button>
        </div>
      </div>
      <div class="field">
        <label>دسته‌بندی</label>
        <div class="qpop-row">
          ${S.settings.cats
            .map(
              (c) =>
                `<button type="button" class="qopt${ed.cat === c.id ? ' on' : ''}" data-act="edCat" data-v="${esc(c.id)}"><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</button>`
            )
            .join('')}
        </div>
      </div>
    </div>

    <div class="field">
      <label>تکرار هوشمند <small class="muted">(اختیاری)</small></label>
      <div class="qpop-row">
        ${RECUR_OPTS.map(([k, lbl]) => `<button type="button" class="qopt${ed.recur === k ? ' on' : ''}" data-act="edRecur" data-v="${k}">${lbl}</button>`).join('')}
      </div>
    </div>
    ${
      projs.length
        ? `<div class="field">
      <label for="ed-proj">پروژه مرتبط <small class="muted">(اختیاری)</small></label>
      <select id="ed-proj" name="projId">
        <option value="">بدون پروژه</option>
        ${projs.map((p) => `<option value="${esc(p.id)}" ${ed.projId === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
      </select>
    </div>`
        : ''
    }
    <details class="ed-more"${ed.moreOpen ? ' open' : ''}>
      <summary>جزئیات بیشتر (لینک، درس، یادآور، زیرکار، یادداشت)</summary>
      <div class="ed-more-body">
        <div class="row2">
          <div class="field">
            <label for="ed-rem">یادآور</label>
            <select id="ed-rem" name="rem">
              <option value="" ${ed.rem === '' ? 'selected' : ''}>پیش‌فرض (${remDef})</option>
              <option value="0" ${ed.rem === '0' ? 'selected' : ''}>سر وقت</option>
              <option value="5" ${ed.rem === '5' ? 'selected' : ''}>${fa(5)} دقیقه قبل</option>
              <option value="10" ${ed.rem === '10' ? 'selected' : ''}>${fa(10)} دقیقه قبل</option>
              <option value="15" ${ed.rem === '15' ? 'selected' : ''}>${fa(15)} دقیقه قبل</option>
              <option value="30" ${ed.rem === '30' ? 'selected' : ''}>${fa(30)} دقیقه قبل</option>
              <option value="60" ${ed.rem === '60' ? 'selected' : ''}>یک ساعت قبل</option>
              <option value="-1" ${ed.rem === '-1' ? 'selected' : ''}>خاموش</option>
            </select>
          </div>
          ${
            subjs.length
              ? `<div class="field">
            <label for="ed-subj">درس مرتبط</label>
            <select id="ed-subj" name="subjId">
              <option value="">بدون درس</option>
              ${subjs
                .map((s) => `<option value="${esc(s.id)}" ${ed.subjId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`)
                .join('')}
            </select>
          </div>`
              : ''
          }
        </div>
        <div class="field">
          <label for="ed-url">لینک مرتبط</label>
          <input id="ed-url" type="url" name="url" value="${esc(ed.url)}" placeholder="https://..." class="ltr">
        </div>
        <div class="field">
          <label>زیرکارها</label>
          <div class="subs-ed">
            ${ed.subs
              .map(
                (s, i) => `<div class="subrow">
              <button type="button" class="hbtn${s.d ? ' on' : ''}" data-act="esubTog" data-idx="${i}" aria-label="تغییر وضعیت زیرکار">${I.chk}</button>
              <span class="${s.d ? 'sd' : ''}" style="flex:1">${esc(s.t)}</span>
              <button type="button" class="iconbtn" data-act="esubDel" data-idx="${i}" aria-label="حذف">${I.x}</button>
            </div>`
              )
              .join('')}
            <div class="qadd">
              <input name="newSub" value="${esc(ed.newSub)}" placeholder="افزودن زیرکار...">
              <button type="button" class="btn sm" data-act="esubAdd">افزودن</button>
            </div>
          </div>
        </div>
        <div class="field">
          <label for="ed-notes">یادداشت</label>
          <textarea id="ed-notes" name="notes" rows="2" placeholder="جزئیات بیشتر...">${esc(ed.notes)}</textarea>
        </div>
      </div>
    </details>

    <div class="dlg-f">
      <button type="submit" class="btn pri">${ed.isNew ? (ed.toInbox ? 'ذخیره در صندوق' : 'افزودن کار') : 'ذخیره تغییرات'}</button>
      ${
        !ed.isNew
          ? `<button type="button" class="btn" data-act="ePush">${I.bell} یادآور دلخواه</button>
             <button type="button" class="btn danger" data-act="editDel">${I.trash} حذف</button>`
          : ''
      }
      <button type="button" class="btn ghost" data-act="editClose">انصراف</button>
    </div>
  </form>`;
}

export function readEditor() {
  const f = $('#edForm');
  if (!f || !ed) return;
  ed.title = f.title.value;
  if (f.date && f.date.value) ed.date = f.date.value;
  ed.start = f.start.value || '';
  ed.end = f.end.value || '';
  ed.est = f.est.value ? Math.max(0, +f.est.value) : 0;
  ed.url = safeUrl(f.url.value);
  ed.rem = f.rem.value;
  if (f.subjId) ed.subjId = f.subjId.value || '';
  if (f.projId) ed.projId = f.projId.value || '';
  ed.notes = f.notes.value || '';
  if (f.newSub) ed.newSub = f.newSub.value || '';
  const det = f.querySelector('.ed-more');
  if (det) ed.moreOpen = det.open;
}

export function saveEditor({ render, toast }) {
  readEditor();
  if (!ed) return;
  const title = ed.title.trim();
  if (!title) {
    toast('اسم کار خالی است');
    return;
  }
  const pendingSub = (ed.newSub || '').trim();
  if (pendingSub) ed.subs.push({ id: rid(), t: pendingSub, d: false });

  if (ed.isNew && ed.toInbox) {
    S.D.inbox.items.unshift({
      id: rid(),
      title,
      cat: ed.cat,
      prio: ed.prio,
      est: ed.est || 0,
      energy: ed.energy || '',
      url: ed.url,
      created: Date.now()
    });
    markDirty('inbox');
    const dlg = $('#taskDlg');
    if (dlg && dlg.open) dlg.close();
    ed = null;
    render();
    toast(`در صندوق ورودی ذخیره شد: ${title}`);
    return;
  }

  let end = ed.end;
  if (ed.start && ed.est && !end) {
    end = minToTime(Math.min(23 * 60 + 59, toMin(ed.start) + ed.est));
  }

  const targetDate = ed.date || S.cur;
  const taskObj = {
    id: ed.id,
    title,
    date: targetDate,
    start: ed.start,
    end,
    est: ed.est || 0,
    spent: ed.spent || 0,
    cat: ed.cat,
    prio: ed.prio,
    energy: ed.energy || '',
    url: ed.url,
    done: ed.done,
    notes: ed.notes.trim(),
    subs: ed.subs,
    created: ed.created || Date.now(),
    updatedAt: Date.now()
  };
  if (ed.rem !== '') taskObj.rem = +ed.rem;
  if (ed.subjId) taskObj.subjId = ed.subjId;
  if (ed.recur) taskObj.recur = ed.recur;
  if (ed.projId) taskObj.projId = ed.projId;

  if (!ed.isNew && ed.origDate !== targetDate) {
    const oldB = B(ed.origDate);
    oldB.tasks = oldB.tasks.filter((t) => t.id !== ed.id);
    markDirty(bkey(ed.origDate));
  }
  const nb = B(targetDate);
  const idx = nb.tasks.findIndex((t) => t.id === ed.id);
  if (idx >= 0) nb.tasks[idx] = taskObj;
  else nb.tasks.push(taskObj);
  markDirty(bkey(targetDate));

  const dlg = $('#taskDlg');
  if (dlg && dlg.open) dlg.close();
  ed = null;
  render();
  toast(idx >= 0 ? 'تغییرات ذخیره شد' : 'کار جدید اضافه شد');
}

export function handleEditorAction(act, el, { render, toast, openPush }) {
  if (!ed) return false;
  if (act === 'editClose') {
    const dlg = $('#taskDlg');
    if (dlg && dlg.open) dlg.close();
    ed = null;
    return true;
  }
  if (act === 'edDatePreset') {
    readEditor();
    const v = el.dataset.v || '';
    if (v === 'inbox') {
      ed.toInbox = true;
    } else {
      ed.toInbox = false;
      ed.date = v;
    }
    drawEditor();
    return true;
  }
  if (act === 'edDurPreset') {
    readEditor();
    const m = Math.max(0, +el.dataset.v || 0);
    ed.est = m || '';
    if (ed.start && m) {
      ed.end = minToTime(Math.min(23 * 60 + 59, toMin(ed.start) + m));
    }
    drawEditor();
    return true;
  }
  if (act === 'edEnergy') {
    readEditor();
    ed.energy = el.dataset.v || '';
    drawEditor();
    return true;
  }
  if (act === 'edPrio') {
    readEditor();
    ed.prio = +el.dataset.v;
    drawEditor();
    return true;
  }
  if (act === 'edCat') {
    readEditor();
    ed.cat = el.dataset.v || ed.cat;
    drawEditor();
    return true;
  }
  if (act === 'edRecur') {
    readEditor();
    ed.recur = el.dataset.v || '';
    drawEditor();
    return true;
  }
  if (act === 'edClear') {
    readEditor();
    const f = el.dataset.f;
    if (f === 'start') ed.start = '';
    if (f === 'end') ed.end = '';
    drawEditor();
    return true;
  }
  if (act === 'esubAdd') {
    readEditor();
    const t = (ed.newSub || '').trim();
    if (t) {
      ed.subs.push({ id: rid(), t, d: false });
      ed.newSub = '';
      ed.moreOpen = true;
      drawEditor();
    }
    return true;
  }
  if (act === 'esubDel') {
    readEditor();
    ed.subs.splice(+el.dataset.idx, 1);
    ed.moreOpen = true;
    drawEditor();
    return true;
  }
  if (act === 'esubTog') {
    readEditor();
    const s = ed.subs[+el.dataset.idx];
    if (s) s.d = !s.d;
    ed.moreOpen = true;
    drawEditor();
    return true;
  }
  if (act === 'ePush') {
    readEditor();
    const pre = { text: ed.title.trim(), date: ed.date, time: ed.start || '', taskId: ed.id, tdate: ed.date };
    const dlg = $('#taskDlg');
    if (dlg && dlg.open) dlg.close();
    openPush(pre);
    return true;
  }
  if (act === 'editDel') {
    const origDate = ed.origDate;
    const b = B(origDate);
    const removed = b.tasks.find((t) => t.id === ed.id);
    b.tasks = b.tasks.filter((t) => t.id !== ed.id);
    markDirty(bkey(origDate));
    const dlg = $('#taskDlg');
    if (dlg && dlg.open) dlg.close();
    ed = null;
    render();
    if (removed) {
      toast('کار حذف شد', () => {
        B(origDate).tasks.push(removed);
        markDirty(bkey(origDate));
        render();
      });
    }
    return true;
  }
  return false;
}

export function handleEditorInput(target) {
  if (!ed || !target.closest('#edForm')) return false;
  if (target.name === 'date') {
    ed.toInbox = false;
    ed.date = target.value || ed.date;
    const lbl = target.closest('.jdate-wrap')?.querySelector('.jdate-lbl');
    if (lbl) lbl.textContent = jlabel(ed.date);
    return true;
  }
  if (target.name === 'start') {
    ed.start = target.value || '';
    if (ed.start && +ed.est) {
      ed.end = minToTime(Math.min(23 * 60 + 59, toMin(ed.start) + +ed.est));
      const endIn = $('#ed-end');
      if (endIn) endIn.value = ed.end;
    }
    return true;
  }
  if (target.name === 'est') {
    ed.est = target.value ? Math.max(0, +target.value) : '';
    if (ed.start && +ed.est) {
      ed.end = minToTime(Math.min(23 * 60 + 59, toMin(ed.start) + +ed.est));
      const endIn = $('#ed-end');
      if (endIn) endIn.value = ed.end;
    }
    return true;
  }
  return false;
}
