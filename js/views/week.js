import { dow, esc, fa, fmtRange, jal, jlabel, MONTHS, today, WD, WDS, weekDates } from '../core/date.js';
import { B, catOf, getWeekGoals, habitCount, isHabitDone, isHabitSkipped, itemsOn, S, sortItems } from '../core/state.js';
import { I } from '../ui/icons.js';

export function vWeek() {
  const ds = weekDates(S.cur, S.settings.weekStart);
  const st = S.settings;
  const t0 = today();
  const a = ds[0];
  const z = ds[6];
  const ja = jal(a);
  const jz = jal(z);
  const title = ja.m === jz.m ? `${fa(ja.d)} تا ${fa(jz.d)} ${MONTHS[ja.m - 1]}` : `${jlabel(a)} تا ${jlabel(z)}`;
  const gl = getWeekGoals(S.cur);

  const cols = ds
    .map((d) => {
      const it = sortItems(itemsOn(d).filter((x) => S.filter === 'all' || x.cat === S.filter));
      const dn = it.filter((x) => x.done).length;
      return `<div class="wcol${d === t0 ? ' today' : ''}" data-drop="${d}">
        <div class="wch" data-act="goday" data-date="${d}" title="باز کردن روز"><b class="num">${fa(jal(d).d)}</b><span>${WD[dow(d)]}</span><small class="muted num" style="margin-inline-start:auto">${fa(dn)}/${fa(it.length)}</small></div>
        <div class="bar"><i style="width:${it.length ? (dn / it.length) * 100 : 0}%"></i></div>
        ${it
          .map(
            (x) =>
              `<div class="wt${x.done ? ' done' : ''}" ${x.kind === 't' ? 'draggable="true"' : ''} data-id="${x.id}" data-date="${d}"><button class="chk" style="--c:${
                catOf(x.cat).color
              }" data-act="toggle" aria-label="انجام شد: ${esc(x.title)}">${I.chk}</button><span data-act="${
                x.kind === 't' ? 'edit' : 'toggle'
              }">${esc(x.title)}${
                x.start
                  ? `<small>${fmtRange(x.start, x.end)}${x.kind === 'r' ? '، تکراری' : ''}</small>`
                  : x.kind === 'r'
                    ? '<small>تکراری</small>'
                    : ''
              }</span></div>`
          )
          .join('')}
        <input class="wadd" data-addday="${d}" id="wadd-${d}" placeholder="+ افزودن" aria-label="افزودن کار به ${WD[dow(d)]}">
      </div>`;
    })
    .join('');

  const hs = st.habits;
  return `<div class="weekhead">
      <h2>${title}</h2><span class="muted num">${MONTHS[ja.m - 1]} ${fa(ja.y)}</span>
      <div class="dnav" style="margin-inline-start:auto">
        <button class="iconbtn" data-act="shift" data-n="-7" aria-label="هفته قبل" title="هفته قبل">${I.prev}</button>
        <button class="btn sm" data-act="today">این هفته</button><button class="btn sm pri" data-act="wizOpen" data-m="weekly">مرور هفتگی</button>
        <button class="iconbtn" data-act="shift" data-n="7" aria-label="هفته بعد" title="هفته بعد">${I.next}</button>
      </div>
    </div>
    <div class="filters" style="margin-bottom:12px">
      <button class="fchip" data-act="filter" data-c="all" aria-pressed="${S.filter === 'all'}">همه</button>
      ${st.cats
        .map((c) => `<button class="fchip" data-act="filter" data-c="${c.id}" aria-pressed="${S.filter === c.id}"><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</button>`)
        .join('')}
      <span class="muted kbd-only" style="font-size:.82em;margin-inline-start:auto">کارها را بین روزها بکش و رها کن.</span>
    </div>
    ${(() => {
      const inb = (S.D.inbox && S.D.inbox.items) || [];
      if (!inb.length) return '';
      return `<div class="inbox-tray">
        <span class="muted"><b>صندوق ورودی (${fa(inb.length)}):</b> بکش روی هر روز هفته</span>
        <div class="inbox-chips">${inb
          .slice(0, 10)
          .map((it) => `<span class="ichip" draggable="true" data-inbox-id="${it.id}">${esc(it.title)}</span>`)
          .join('')}</div>
      </div>`;
    })()}
    <div class="wscroll"><div class="wgrid">${cols}</div></div>
    <div class="wlower">
      <section class="card">
        <h3>هدف‌های این هفته<span class="sp num">${fa(gl.filter((g) => g.d).length)} از ${fa(gl.length)}</span></h3>
        ${gl
          .map(
            (g) =>
              `<div class="goal${g.d ? ' done' : ''}"><button class="hbtn${g.d ? ' on' : ''}" data-act="goal" data-g="${
                g.id
              }" aria-pressed="${g.d}" aria-label="${esc(g.t)}">${I.chk}</button><span>${esc(g.t)}${
                g.sample ? ' <span class="tag smp">نمونه</span>' : ''
              }</span><button class="x" data-act="delGoal" data-g="${g.id}" aria-label="حذف هدف">${I.x}</button></div>`
          )
          .join('')}
        <form id="gform" class="qadd" style="margin-top:8px"><input id="ga" placeholder="هدف تازه برای این هفته" aria-label="هدف تازه"><button class="btn" type="submit">${I.plus}</button></form>
      </section>
      <section class="card">
        <h3>جدول عادت‌ها</h3>
        ${
          hs.length
            ? `<div class="hmx"><table><thead><tr><th>عادت</th>${ds
                .map((d) => `<th>${WDS[dow(d)]}<br><span class="num">${fa(jal(d).d)}</span></th>`)
                .join('')}</tr></thead><tbody>
                ${hs
                  .map(
                    (h) =>
                      `<tr><td>${esc(h.name)}</td>${ds
                        .map((d) => {
                          if (!h.days.includes(dow(d))) return '<td class="off">–</td>';
                          const on = isHabitDone(h, d);
                          const sk = isHabitSkipped(h, d);
                          if (sk) return `<td class="off" title="مرخصی">مرخصی</td>`;
                          if (h.type === 'num') {
                            const c = habitCount(h, d);
                            return `<td><button class="hbtn${on ? ' on' : ''} num" data-act="habitNum" data-h="${h.id}" data-date="${d}" data-delta="1" title="${esc(h.name)}">${fa(c)}</button></td>`;
                          }
                          return `<td><button class="hbtn${on ? ' on' : ''}" data-act="habit" data-h="${
                            h.id
                          }" data-date="${d}" aria-pressed="${on}" aria-label="${esc(h.name)} ${WD[dow(d)]}">${I.chk}</button></td>`;
                        })
                        .join('')}</tr>`
                  )
                  .join('')}
              </tbody></table></div>`
            : '<div class="muted">عادتی تعریف نشده.</div>'
        }
      </section>
    </div>`;
}
