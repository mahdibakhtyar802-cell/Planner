import { $, addD, bkey, daysTo, dow, dueLabel, esc, fa, fmtMin, jlabel, rid, today, WD, weekDates } from '../core/date.js';
import { B, catOf, getWeekGoals, itemsOn, S } from '../core/state.js';
import { markDirty } from '../core/storage.js';
import { I } from '../ui/icons.js';

/**
 * Sunsama / Akiflow-inspired Daily Planning (Morning), Daily Review (Evening),
 * and Weekly Review (Friday/End-of-Week) Wizard.
 */
let wz = { mode: 'morning', step: 0 };

export function openWizard(mode) {
  const h = new Date().getHours();
  wz.mode = mode || (h >= 19 ? 'evening' : 'morning');
  wz.step = 0;
  const dlg = $('#wizDlg');
  if (!dlg) return;
  drawWizard();
  if (!dlg.open) dlg.showModal();
}

function getOverdue() {
  const d = today();
  const over = [];
  for (let i = 1; i <= 14; i++) {
    const p = addD(d, -i);
    const b = S.B[bkey(p)];
    if (!b) continue;
    b.tasks.filter((t) => t.date === p && !t.done).forEach((t) => over.push(t));
  }
  return over;
}

function getWeekUnfinished() {
  const ds = weekDates(S.cur, S.settings.weekStart);
  const out = [];
  ds.forEach((d) => {
    const b = S.B[bkey(d)];
    if (!b) return;
    b.tasks.filter((t) => t.date === d && !t.done).forEach((t) => out.push(t));
  });
  return out;
}

export function drawWizard() {
  const dlg = $('#wizDlg');
  if (!dlg) return;
  const d = today();
  const tm = addD(d, 1);
  const isM = wz.mode === 'morning';
  const isW = wz.mode === 'weekly';
  const steps = isW
    ? ['کارهای ناتمام هفته', 'گزارش پیشرفت هفته', '۳ اولویت هفته بعد']
    : isM
      ? ['کارهای معوق و صندوق ورودی', 'انتخاب ۳ اولویت امروز', 'مرور برنامه امروز']
      : ['مرور امروز', 'انتقال کارهای ناتمام', 'یادداشت شبانه'];

  let body = '';

  if (isW) {
    const ds = weekDates(S.cur, S.settings.weekStart);
    const nextWeekStart = addD(ds[6], 1);
    if (wz.step === 0) {
      const unf = getWeekUnfinished();
      body = unf.length
        ? `<p class="muted">این <b>${fa(unf.length)}</b> کار از این هفته باقی مانده. به هفته بعد یا صندوق ورودی منتقلشان کن:</p>
           <div class="wiz-list">${unf
             .map(
               (t) => `<div class="wiz-row">
                 <div><b>${esc(t.title)}</b><small>${WD[dow(t.date)]} ${jlabel(t.date)}</small></div>
                 <button class="btn sm pri" data-act="wizMoveNextWeek" data-id="${t.id}" data-date="${t.date}" data-to="${nextWeekStart}">هفته بعد</button>
                 <button class="btn sm" data-act="wizToInbox" data-id="${t.id}" data-date="${t.date}">صندوق</button>
                 <button class="iconbtn" data-act="wizDelOver" data-id="${t.id}" data-date="${t.date}" aria-label="حذف">${I.trash}</button>
               </div>`
             )
             .join('')}</div>`
        : '<div class="empty">عالیه! تمام کارهای این هفته انجام شده‌اند.</div>';
    } else if (wz.step === 1) {
      let tot = 0;
      let done = 0;
      let foc = 0;
      let studyM = 0;
      ds.forEach((x) => {
        const it = itemsOn(x);
        tot += it.length;
        done += it.filter((k) => k.done).length;
        foc += Object.values(B(x).focus[x] || {}).reduce((a, b) => a + b, 0);
        studyM += (B(x).st[x] || []).reduce((a, s) => a + (+s.min || 0), 0);
      });
      const gl = getWeekGoals(S.cur);
      const glDone = gl.filter((g) => g.d).length;
      const exams = (S.D.term.deadlines || []).filter((x) => !x.done && daysTo(x.date) >= 0 && daysTo(x.date) <= 21);
      body = `<div class="kpis" style="margin-bottom:12px">
        <div class="kpi"><small>کارهای هفته</small><b class="num">${fa(done)} از ${fa(tot)}</b></div>
        <div class="kpi"><small>اهداف هفته</small><b class="num">${fa(glDone)} از ${fa(gl.length)}</b></div>
        <div class="kpi"><small>تمرکز</small><b class="num">${fmtMin(foc)}</b></div>
        <div class="kpi"><small>مطالعه</small><b class="num">${fmtMin(studyM)}</b></div>
      </div>
      ${
        exams.length
          ? `<div class="muted" style="margin-bottom:6px">امتحانات و ددلاین‌های ۲۱ روز آینده:</div>
             <div class="wiz-list">${exams
               .slice(0, 4)
               .map((x) => `<div class="wiz-row"><div><b>${esc(x.title)}</b><small>${jlabel(x.date)}</small></div><span class="tag hi">${dueLabel(daysTo(x.date))}</span></div>`)
               .join('')}</div>`
          : '<div class="muted">امتحان فوری در ۳ هفته آینده ثبت نشده.</div>'
      }`;
    } else {
      body = `<p class="muted">۳ اولویت اصلی هفته آینده (شروع از ${jlabel(nextWeekStart)}) را قفل کن تا در اهداف هفته بعد ثبت شوند:</p>
        <div class="wiz-top3">
          ${[0, 1, 2]
            .map(
              (i) =>
                `<div class="field"><label>اولویت ${fa(i + 1)} هفته بعد</label><input id="wnw${i}" data-next="${nextWeekStart}" placeholder="مثلاً: اتمام فصل ۴ یا تحویل پروژه..."></div>`
            )
            .join('')}
        </div>`;
    }
  } else if (isM) {
    if (wz.step === 0) {
      const over = getOverdue();
      const inbox = ((S.D.inbox && S.D.inbox.items) || []).slice(0, 5);
      body = `${
        over.length
          ? `<p class="muted">این <b>${fa(over.length)}</b> کار از روزهای قبل ناتمام مانده:</p>
             <div class="wiz-list">${over
               .map(
                 (t) => `<div class="wiz-row">
                   <div><b>${esc(t.title)}</b><small>${WD[dow(t.date)]} ${jlabel(t.date)}</small></div>
                   <button class="btn sm pri" data-act="wizMoveToday" data-id="${t.id}" data-date="${t.date}">به امروز</button>
                   <button class="iconbtn" data-act="wizDelOver" data-id="${t.id}" data-date="${t.date}" aria-label="حذف">${I.trash}</button>
                 </div>`
               )
               .join('')}</div>
             <button class="btn sm" data-act="wizAllToday" style="margin:8px 0 12px">انتقال همه به امروز</button>`
          : '<div class="empty" style="margin-bottom:10px">کار معوقی از روزهای قبل نداری.</div>'
      }
      ${
        inbox.length
          ? `<p class="muted" style="margin:8px 0 6px">از صندوق ورودی چیزی برای امروز می‌خواهی؟</p>
             <div class="wiz-list">${inbox
               .map(
                 (it) => `<div class="wiz-row">
                   <div><b>${esc(it.title)}</b></div>
                   <button class="btn sm" data-act="inboxTo" data-id="${it.id}" data-d="${d}">اضافه به امروز</button>
                 </div>`
               )
               .join('')}</div>`
          : ''
      }`;
    } else if (wz.step === 1) {
      const jr = (B(d).jr && B(d).jr[d]) || {};
      const top3 = jr.top3 || [{ t: '', d: false }, { t: '', d: false }, { t: '', d: false }];
      body = `<p class="muted">۳ کار مهمی که اگر امروز فقط همین‌ها را تمام کنی، روزت موفق بوده:</p>
        <div class="wiz-top3">
          ${[0, 1, 2]
            .map(
              (i) =>
                `<div class="field"><label>اولویت ${fa(i + 1)}</label><input id="wt${i}" value="${esc(
                  (top3[i] && top3[i].t) || ''
                )}" placeholder="کار مهم شماره ${fa(i + 1)}…"></div>`
            )
            .join('')}
        </div>
        <label style="display:flex;align-items:center;gap:8px;margin-top:8px;font-size:.9em">
          <input type="checkbox" id="wAddTasks" checked> اگر در لیست امروز نیستند، خودکار به کارهای امروز اضافه شوند
        </label>`;
    } else {
      const all = itemsOn(d);
      const totMin = all.reduce((a, x) => a + (x.est || 30), 0);
      body = `<p class="muted">امروز <b>${fa(all.length)}</b> کار در برنامه‌ات داری (حدود <b>${fmtMin(totMin)}</b>).</p>
        <div class="wiz-list">${all
          .slice(0, 8)
          .map((x) => {
            const c = catOf(x.cat);
            return `<div class="wiz-row"><i class="dot" style="background:${c.color}"></i><div><b>${esc(x.title)}</b><small>${
              x.start ? fa(x.start) : 'بدون ساعت'
            }</small></div></div>`;
          })
          .join('')}</div>
        ${all.length > 8 ? `<div class="muted" style="margin-top:6px">و ${fa(all.length - 8)} کار دیگر…</div>` : ''}`;
    }
  } else {
    const all = itemsOn(d);
    const done = all.filter((x) => x.done);
    const undone = all.filter((x) => !x.done && x.kind === 't');
    const foc = Object.values(B(d).focus[d] || {}).reduce((a, b) => a + b, 0);
    if (wz.step === 0) {
      body = `<div class="kpis" style="margin-bottom:12px">
          <div class="kpi"><small>انجام شده</small><b class="num">${fa(done.length)} از ${fa(all.length)}</b></div>
          <div class="kpi"><small>زمان تمرکز</small><b class="num">${fmtMin(foc)}</b></div>
        </div>
        <p class="muted">${
          done.length ? 'کارهایی که امروز به سرانجام رساندی:' : 'هنوز کاری تیک نخورده؛ اشکالی ندارد، فردا روز تازه‌ای است.'
        }</p>
        <div class="wiz-list">${done
          .slice(0, 6)
          .map((x) => `<div class="wiz-row">${I.chk}<div><b>${esc(x.title)}</b></div></div>`)
          .join('')}</div>`;
    } else if (wz.step === 1) {
      body = undone.length
        ? `<p class="muted">این <b>${fa(undone.length)}</b> کار هنوز انجام نشده. می‌خواهی به فردا (${jlabel(tm)}) منتقل شوند؟</p>
           <div class="wiz-list">${undone
             .map(
               (t) => `<div class="wiz-row">
                 <div><b>${esc(t.title)}</b></div>
                 <button class="btn sm pri" data-act="wizToTomorrow" data-id="${t.id}">به فردا</button>
                 <button class="btn sm" data-act="wizToInbox" data-id="${t.id}" data-date="${d}">صندوق</button>
               </div>`
             )
             .join('')}</div>
           <button class="btn sm" data-act="wizAllTomorrow" style="margin-top:10px">انتقال همه به فردا</button>`
        : '<div class="empty">همه‌ی کارهای امروز تمام شده‌اند! خسته نباشی.</div>';
    } else {
      const note = B(d).notes[d] || '';
      body = `<p class="muted">یک خط کوتاه برای بستن امروز بنویس (چه چیزی خوب پیش رفت؟ فردا چه کار متفاوتی می‌کنی؟):</p>
        <textarea class="note" id="wizNote" rows="4" placeholder="مرور کوتاه شبانه…">${esc(note)}</textarea>`;
    }
  }

  dlg.innerHTML = `<div class="dlg-body">
    <div class="dlg-h">
      <h3>${isW ? 'مرور هفتگی' : isM ? 'برنامه‌ریزی صبحگاهی' : 'مرور شبانه'}</h3>
      <div class="seg">
        <button type="button" class="${wz.mode === 'morning' ? 'on' : ''}" data-act="wizMode" data-m="morning">صبح</button>
        <button type="button" class="${wz.mode === 'evening' ? 'on' : ''}" data-act="wizMode" data-m="evening">شب</button>
        <button type="button" class="${wz.mode === 'weekly' ? 'on' : ''}" data-act="wizMode" data-m="weekly">هفتگی</button>
      </div>
      <button type="button" class="iconbtn" data-act="wizClose" aria-label="بستن">${I.x}</button>
    </div>
    <div class="wiz-steps">${steps
      .map((s, i) => `<span class="wstep${i === wz.step ? ' on' : i < wz.step ? ' dn' : ''}">${fa(i + 1)}. ${s}</span>`)
      .join('')}</div>
    <div class="wiz-body">${body}</div>
    <div class="dlg-f">
      ${wz.step > 0 ? '<button type="button" class="btn" data-act="wizPrev">قبلی</button>' : ''}
      ${
        wz.step < steps.length - 1
          ? '<button type="button" class="btn pri" data-act="wizNext">بعدی</button>'
          : '<button type="button" class="btn pri" data-act="wizFinish">پایان و ذخیره</button>'
      }
    </div>
  </div>`;
}

export function handleWizardAction(act, el, { addTask, moveTask, render, toast }) {
  const d = today();
  const tm = addD(d, 1);
  if (act === 'wizClose') {
    const dlg = $('#wizDlg');
    if (dlg && dlg.open) dlg.close();
    return true;
  }
  if (act === 'wizMode') {
    wz.mode = el.dataset.m;
    wz.step = 0;
    drawWizard();
    return true;
  }
  if (act === 'wizMoveToday') {
    moveTask(el.dataset.id, el.dataset.date, d);
    drawWizard();
    render();
    return true;
  }
  if (act === 'wizMoveNextWeek') {
    moveTask(el.dataset.id, el.dataset.date, el.dataset.to);
    drawWizard();
    render();
    toast('به هفته بعد منتقل شد');
    return true;
  }
  if (act === 'wizToInbox') {
    const fromD = el.dataset.date || d;
    const b = B(fromD);
    const idx = b.tasks.findIndex((t) => t.id === el.dataset.id);
    if (idx >= 0) {
      const [t] = b.tasks.splice(idx, 1);
      S.D.inbox.items.unshift({
        id: rid(),
        title: t.title,
        cat: t.cat,
        prio: t.prio,
        est: t.est || 0,
        energy: t.energy || 'mid',
        url: t.url || '',
        created: Date.now()
      });
      markDirty(bkey(fromD));
      markDirty('inbox');
      drawWizard();
      render();
      toast('به صندوق ورودی منتقل شد');
    }
    return true;
  }
  if (act === 'wizAllToday') {
    getOverdue().forEach((t) => moveTask(t.id, t.date, d));
    drawWizard();
    render();
    toast('همه‌ی کارهای معوق به امروز منتقل شدند');
    return true;
  }
  if (act === 'wizDelOver') {
    const b = B(el.dataset.date);
    b.tasks = b.tasks.filter((t) => t.id !== el.dataset.id);
    markDirty(bkey(el.dataset.date));
    drawWizard();
    render();
    return true;
  }
  if (act === 'wizToTomorrow') {
    moveTask(el.dataset.id, d, tm);
    drawWizard();
    render();
    return true;
  }
  if (act === 'wizAllTomorrow') {
    itemsOn(d)
      .filter((x) => !x.done && x.kind === 't')
      .forEach((t) => moveTask(t.id, d, tm));
    drawWizard();
    render();
    toast('کارهای ناتمام به فردا منتقل شدند');
    return true;
  }
  if (act === 'wizPrev') {
    wz.step = Math.max(0, wz.step - 1);
    drawWizard();
    return true;
  }
  if (act === 'wizNext' || act === 'wizFinish') {
    if (wz.mode === 'morning' && wz.step === 1) {
      const vals = [0, 1, 2].map((i) => ($('#wt' + i) ? $('#wt' + i).value.trim() : ''));
      const b = B(d);
      b.jr = b.jr || {};
      b.jr[d] = b.jr[d] || {};
      b.jr[d].top3 = vals.map((t, i) => ({ t, d: !!(b.jr[d].top3 && b.jr[d].top3[i] && b.jr[d].top3[i].d) }));
      markDirty(bkey(d));
      if ($('#wAddTasks') && $('#wAddTasks').checked) {
        const existing = B(d).tasks.filter((t) => t.date === d).map((t) => t.title);
        vals.forEach((t) => {
          if (t && !existing.includes(t)) addTask({ date: d, title: t, prio: 2, energy: 'high' });
        });
      }
      render();
    }
    if (wz.mode === 'evening' && wz.step === 2 && $('#wizNote')) {
      B(d).notes[d] = $('#wizNote').value;
      markDirty(bkey(d));
      render();
    }
    if (wz.mode === 'weekly' && wz.step === 2) {
      const el0 = $('#wnw0');
      const nextDate = el0 ? el0.dataset.next : addD(d, 1);
      const gl = getWeekGoals(nextDate);
      let added = 0;
      [0, 1, 2].forEach((i) => {
        const v = $('#wnw' + i) ? $('#wnw' + i).value.trim() : '';
        if (v) {
          gl.push({ id: rid(), t: v, d: false });
          added++;
        }
      });
      if (added) {
        markDirty(bkey(nextDate));
        render();
      }
    }
    if (act === 'wizNext') {
      wz.step++;
      drawWizard();
    } else {
      const dlg = $('#wizDlg');
      if (dlg && dlg.open) dlg.close();
      toast(wz.mode === 'weekly' ? 'مرور هفتگی ثبت شد!' : wz.mode === 'morning' ? 'برنامه‌ی امروز آماده شد!' : 'مرور شبانه ذخیره شد. شب بخیر!');
    }
    return true;
  }
  return false;
}
