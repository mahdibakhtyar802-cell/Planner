import { addD, bkey, daysTo, dow, dueCls, dueLabel, esc, fa, fmtMin, jlabel, rid, today, WD } from '../core/date.js';
import { B, catOf, S } from '../core/state.js';
import { markDirty } from '../core/storage.js';
import { I } from '../ui/icons.js';

const PROJ_COLORS = ['#2F6FDB', '#0E7C72', '#D9822B', '#C2417A', '#6D4AFF', '#2E9E6B'];
let logQ = '';
let logCat = 'all';

export function allProjectTasks(projId) {
  const out = [];
  for (const b of Object.values(S.B)) {
    for (const t of b.tasks || []) {
      if (t.projId === projId) out.push(t);
    }
  }
  out.sort((a, z) => Number(a.done) - Number(z.done) || (a.date || '').localeCompare(z.date || ''));
  return out;
}

export function projectOf(projId) {
  if (!projId) return null;
  const list = S.D.goals?.projects || [];
  return list.find((p) => p.id === projId) || null;
}

export function pProjects() {
  const projects = S.D.goals?.projects || [];
  return `<div class="proj-wrap">
    <section class="card">
      <h3>پروژه‌ی جدید<span class="sp">گروه‌بندی کارهای چندمرحله‌ای با نوار پیشرفت</span></h3>
      <form id="projForm" class="proj-new">
        <input id="projName" placeholder="نام پروژه (مثلاً: پروژه پایانی، جمع‌بندی میان‌ترم…)" required>
        <input id="projDl" type="date" aria-label="ددلاین اختیاری">
        <select id="projCol" aria-label="رنگ پروژه">
          ${PROJ_COLORS.map((c, i) => `<option value="${c}">رنگ ${fa(i + 1)}</option>`).join('')}
        </select>
        <button type="submit" class="btn pri">${I.plus}ایجاد پروژه</button>
      </form>
    </section>
    ${
      projects.length
        ? `<div class="proj-grid">${projects
            .map((p) => {
              const tasks = allProjectTasks(p.id);
              const done = tasks.filter((t) => t.done).length;
              const pct = tasks.length ? Math.round((done / tasks.length) * 100) : 0;
              const dl = p.deadline ? daysTo(p.deadline) : null;
              return `<section class="card proj-card" style="--pc:${esc(p.color || '#2F6FDB')}">
                <div class="proj-h">
                  <div class="proj-title">
                    <i class="dot" style="background:${esc(p.color || '#2F6FDB')}"></i>
                    <b>${esc(p.name)}</b>
                    ${dl != null ? `<span class="cd ${dueCls(dl)} num">${dueLabel(dl)}</span>` : ''}
                  </div>
                  <div class="proj-meta">
                    <span class="num muted">${fa(done)} از ${fa(tasks.length)} (${fa(pct)}٪)</span>
                    <button type="button" class="iconbtn" data-act="projDel" data-id="${esc(p.id)}" aria-label="حذف پروژه" title="حذف پروژه">${I.trash}</button>
                  </div>
                </div>
                <div class="bar" style="margin:8px 0 10px"><i style="width:${pct}%;background:${esc(p.color || 'var(--accent)')}"></i></div>
                <form class="qadd proj-add" data-proj="${esc(p.id)}">
                  <input name="ptask" placeholder="افزودن کار به «${esc(p.name)}»…" autocomplete="off">
                  <button type="submit" class="btn sm pri">${I.plus}افزودن</button>
                </form>
                <div class="proj-tasks">
                  ${
                    tasks.length
                      ? tasks
                          .slice(0, 12)
                          .map(
                            (t) => `<div class="pt-row${t.done ? ' done' : ''}" data-id="${esc(t.id)}" data-date="${esc(t.date)}">
                              <button type="button" class="hbtn${t.done ? ' on' : ''}" data-act="toggle" aria-label="تغییر وضعیت">${I.chk}</button>
                              <span class="pt-t" data-act="edit">${esc(t.title)}</span>
                              <span class="muted num">${esc(jlabel(t.date))}</span>
                            </div>`
                          )
                          .join('')
                      : '<div class="muted" style="font-size:12.5px;padding:4px 0">هنوز کاری به این پروژه وصل نشده.</div>'
                  }
                </div>
              </section>`;
            })
            .join('')}</div>`
        : `<div class="empty empty-art"><svg class="empty-ico" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="9" y="11" width="30" height="26" rx="5" stroke="currentColor" stroke-width="1.8" opacity=".3"/><path d="M16 21h16M16 28h10" stroke="var(--accent)" stroke-width="2.2" stroke-linecap="round"/></svg><b>هنوز پروژه‌ای نساخته‌ای</b><p class="muted">پروژه‌های چندمرحله‌ای مثل پروژه پایانی یا جمع‌بندی امتحان را از کادر بالا بساز.</p></div>`
    }
  </div>`;
}

export function pLogbook() {
  const doneList = [];
  for (const b of Object.values(S.B)) {
    for (const t of b.tasks || []) {
      if (!t.done) continue;
      if (logCat !== 'all' && t.cat !== logCat) continue;
      if (logQ && !(t.title || '').toLowerCase().includes(logQ.toLowerCase())) continue;
      doneList.push(t);
    }
  }
  doneList.sort((a, z) => (z.date || '').localeCompare(a.date || '') || (z.updatedAt || 0) - (a.updatedAt || 0));
  const totalSpent = doneList.reduce((acc, t) => acc + (t.spent || 0), 0);

  // Group by date
  const groups = new Map();
  for (const t of doneList.slice(0, 120)) {
    const k = t.date || '';
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(t);
  }

  return `<div class="log-wrap">
    <section class="card">
      <h3>دفترچه کارهای انجام‌شده (Logbook)<span class="sp num">${fa(doneList.length)} کار · ${fmtMin(totalSpent)} تمرکز</span></h3>
      <div class="log-bar">
        <input id="logSearch" value="${esc(logQ)}" placeholder="جستجو در کارهای انجام‌شده…" aria-label="جستجو در دفترچه">
      </div>
      <div class="filters" style="margin-top:8px">
        <button type="button" class="fchip" data-act="logCat" data-c="all" aria-pressed="${logCat === 'all'}">همه</button>
        ${S.settings.cats
          .map(
            (c) =>
              `<button type="button" class="fchip" data-act="logCat" data-c="${esc(c.id)}" aria-pressed="${logCat === c.id}"><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</button>`
          )
          .join('')}
      </div>
    </section>
    ${
      groups.size
        ? [...groups.entries()]
            .map(([d, list]) => {
              const lbl = d ? `${WD[dow(d)]} ${jlabel(d)}` : 'بدون تاریخ';
              return `<section class="card log-grp">
                <h4>${esc(lbl)}<span class="sp num">${fa(list.length)} کار</span></h4>
                <div class="proj-tasks">${list
                  .map((t) => {
                    const c = catOf(t.cat);
                    const pr = projectOf(t.projId);
                    return `<div class="pt-row done" data-id="${esc(t.id)}" data-date="${esc(t.date)}">
                      <button type="button" class="hbtn on" data-act="toggle" title="برگرداندن به انجام‌نشده" aria-label="برگرداندن">${I.chk}</button>
                      <span class="pt-t" data-act="edit">${esc(t.title)}</span>
                      <span class="chip"><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</span>
                      ${pr ? `<span class="chip"><i class="dot" style="background:${pr.color}"></i>${esc(pr.name)}</span>` : ''}
                      ${t.spent ? `<span class="chip num">${fmtMin(t.spent)}</span>` : ''}
                    </div>`;
                  })
                  .join('')}</div>
              </section>`;
            })
            .join('')
        : '<div class="empty">هنوز کار انجام‌شده‌ای با این فیلتر ثبت نشده است.</div>'
    }
  </div>`;
}

export function handleProjLogAction(act, el, { render, toast }) {
  if (act === 'projDel') {
    const id = el.dataset.id;
    const arr = S.D.goals.projects || [];
    const idx = arr.findIndex((p) => p.id === id);
    if (idx >= 0) {
      arr.splice(idx, 1);
      markDirty('goals');
      render();
      toast('پروژه حذف شد');
    }
    return true;
  }
  if (act === 'logCat') {
    logCat = el.dataset.c || 'all';
    render();
    return true;
  }
  return false;
}

export function handleProjLogSubmit(f, { addTask, render, toast }) {
  if (f.id === 'projForm') {
    const name = (f.querySelector('#projName')?.value || '').trim();
    if (!name) return true;
    const deadline = f.querySelector('#projDl')?.value || '';
    const color = f.querySelector('#projCol')?.value || PROJ_COLORS[0];
    if (!Array.isArray(S.D.goals.projects)) S.D.goals.projects = [];
    S.D.goals.projects.unshift({ id: rid(), name, color, deadline, created: Date.now() });
    markDirty('goals');
    render();
    toast(`پروژه «${name}» ساخته شد`);
    return true;
  }
  if (f.classList.contains('proj-add')) {
    const projId = f.dataset.proj;
    const inp = f.querySelector('input[name=ptask]');
    const title = (inp?.value || '').trim();
    if (!title || !projId) return true;
    addTask({ date: S.cur || today(), title, projId });
    inp.value = '';
    render();
    toast(`به پروژه اضافه شد: ${title}`);
    return true;
  }
  return false;
}

export function handleProjLogInput(target, { render }) {
  if (!target || target.id !== 'logSearch') return false;
  logQ = target.value || '';
  render();
  setTimeout(() => {
    const inp = document.getElementById('logSearch');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
    }
  }, 10);
  return true;
}
