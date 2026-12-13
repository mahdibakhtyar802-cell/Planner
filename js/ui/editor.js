import { $, bkey, esc, fa, jlabel, rid } from '../core/date.js';
import { B, findTask, S, safeUrl } from '../core/state.js';
import { markDirty } from '../core/storage.js';
import { I } from './icons.js';
import { remLabel } from '../features/reminders.js';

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
      start: t.start || '',
      end: t.end || '',
      est: t.est || '',
      cat: t.cat || 'work',
      prio: t.prio ?? 1,
      energy: t.energy || 'mid',
      url: t.url || '',
      rem: t.rem == null ? '' : String(t.rem),
      subjId: t.subjId || '',
      notes: t.notes || '',
      done: !!t.done,
      spent: t.spent || 0,
      created: t.created || Date.now(),
      subs: (t.subs || []).map((s) => ({ id: s.id || rid(), t: s.t || '', d: !!s.d })),
      newSub: ''
    };
  } else {
    const p = prefill || {};
    ed = {
      isNew: true,
      origDate: p.date || targetD,
      id: rid(),
      title: p.title || '',
      date: p.date || targetD,
      start: p.start || '',
      end: p.end || '',
      est: p.est || '',
      cat: p.cat || (S.settings.cats[0] && S.settings.cats[0].id) || 'work',
      prio: p.prio ?? 1,
      energy: p.energy || 'mid',
      url: p.url || '',
      rem: p.rem == null ? '' : String(p.rem),
      subjId: p.subjId || '',
      notes: p.notes || '',
      done: false,
      spent: 0,
      created: Date.now(),
      subs: [],
      newSub: ''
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
  const remDef = remLabel(S.settings.remind.before);
  dlg.innerHTML = `<form id="edForm" class="dlg-body" novalidate>
    <div class="dlg-h">
      <h3>${ed.isNew ? 'کار جدید' : 'ویرایش کار'}</h3>
      <button type="button" class="iconbtn" data-act="editClose" aria-label="بستن">${I.x}</button>
    </div>
    <div class="field">
      <label for="ed-title">عنوان</label>
      <input id="ed-title" name="title" value="${esc(ed.title)}" placeholder="مثلاً: تمرین فصل ۳، تماس با استاد..." required>
    </div>
    <div class="row2">
      <div class="field">
        <label for="ed-date">تاریخ</label>
        <div class="jdate-wrap">
          <span class="jdate-lbl">${esc(jlabel(ed.date))}</span>
          <input id="ed-date" type="date" name="date" value="${esc(ed.date)}">
        </div>
      </div>
      <div class="field">
        <label for="ed-cat">دسته‌بندی</label>
        <select id="ed-cat" name="cat">
          ${S.settings.cats
            .map((c) => `<option value="${esc(c.id)}" ${ed.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`)
            .join('')}
        </select>
      </div>
    </div>
    <div class="row3">
      <div class="field">
        <label for="ed-start">شروع</label>
        <input id="ed-start" type="time" name="start" value="${esc(ed.start)}" class="ltr">
      </div>
      <div class="field">
        <label for="ed-end">پایان</label>
        <input id="ed-end" type="time" name="end" value="${esc(ed.end)}" class="ltr">
      </div>
      <div class="field">
        <label for="ed-est">مدت تخمینی (دقیقه)</label>
        <input id="ed-est" type="number" min="0" max="600" name="est" value="${esc(ed.est)}" placeholder="مثلاً 45" class="num">
      </div>
    </div>
    <div class="row3">
      <div class="field">
        <label for="ed-prio">اهمیت</label>
        <select id="ed-prio" name="prio">
          <option value="2" ${ed.prio === 2 ? 'selected' : ''}>مهم / فوری</option>
          <option value="1" ${ed.prio === 1 ? 'selected' : ''}>معمولی</option>
          <option value="0" ${ed.prio === 0 ? 'selected' : ''}>کم‌اهمیت</option>
        </select>
      </div>
      <div class="field">
        <label for="ed-energy">میزان انرژی</label>
        <select id="ed-energy" name="energy">
          <option value="low" ${ed.energy === 'low' ? 'selected' : ''}>سبک</option>
          <option value="mid" ${ed.energy === 'mid' ? 'selected' : ''}>متوسط</option>
          <option value="high" ${ed.energy === 'high' ? 'selected' : ''}>سنگین / فکری</option>
        </select>
      </div>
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
    </div>
    <div class="field">
      <label for="ed-url">لینک مرتبط (کلاس آنلاین، جزوه، سند...)</label>
      <input id="ed-url" type="url" name="url" value="${esc(ed.url)}" placeholder="https://..." class="ltr">
    </div>
    ${
      subjs.length
        ? `<div class="field">
      <label for="ed-subj">درس مرتبط (برای ثبت خودکار تایمر مطالعه)</label>
      <select id="ed-subj" name="subjId">
        <option value="">بدون درس</option>
        ${subjs
          .map((s) => `<option value="${esc(s.id)}" ${ed.subjId === s.id ? 'selected' : ''}>${esc(s.name)}</option>`)
          .join('')}
      </select>
    </div>`
        : ''
    }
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
    <div class="dlg-f">
      <button type="submit" class="btn pri">${ed.isNew ? 'افزودن کار' : 'ذخیره تغییرات'}</button>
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
  ed.date = f.date.value || ed.date;
  ed.start = f.start.value || '';
  ed.end = f.end.value || '';
  ed.est = f.est.value ? Math.max(0, +f.est.value) : 0;
  ed.cat = f.cat.value || 'work';
  ed.prio = +f.prio.value;
  ed.energy = f.energy.value || 'mid';
  ed.url = safeUrl(f.url.value);
  ed.rem = f.rem.value;
  if (f.subjId) ed.subjId = f.subjId.value || '';
  ed.notes = f.notes.value || '';
  if (f.newSub) ed.newSub = f.newSub.value || '';
}

export function saveEditor({ render, toast }) {
  readEditor();
  if (!ed) return;
  const title = ed.title.trim();
  if (!title) {
    toast('عنوان کار خالی است');
    return;
  }
  const pendingSub = (ed.newSub || '').trim();
  if (pendingSub) ed.subs.push({ id: rid(), t: pendingSub, d: false });
  const targetDate = ed.date || S.cur;
  const taskObj = {
    id: ed.id,
    title,
    date: targetDate,
    start: ed.start,
    end: ed.end,
    est: ed.est || 0,
    spent: ed.spent || 0,
    cat: ed.cat,
    prio: ed.prio,
    energy: ed.energy,
    url: ed.url,
    done: ed.done,
    notes: ed.notes.trim(),
    subs: ed.subs,
    created: ed.created || Date.now(),
    updatedAt: Date.now()
  };
  if (ed.rem !== '') taskObj.rem = +ed.rem;
  if (ed.subjId) taskObj.subjId = ed.subjId;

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
  if (act === 'esubAdd') {
    readEditor();
    const t = (ed.newSub || '').trim();
    if (t) {
      ed.subs.push({ id: rid(), t, d: false });
      ed.newSub = '';
      drawEditor();
    }
    return true;
  }
  if (act === 'esubDel') {
    readEditor();
    ed.subs.splice(+el.dataset.idx, 1);
    drawEditor();
    return true;
  }
  if (act === 'esubTog') {
    readEditor();
    const s = ed.subs[+el.dataset.idx];
    if (s) s.d = !s.d;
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
    ed.date = target.value || ed.date;
    const lbl = target.closest('.jdate-wrap')?.querySelector('.jdate-lbl');
    if (lbl) lbl.textContent = jlabel(ed.date);
    return true;
  }
  return false;
}
