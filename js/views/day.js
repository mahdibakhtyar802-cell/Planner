import {
  addD,
  bkey,
  daysTo,
  dow,
  dueCls,
  dueLabel,
  esc,
  fa,
  fmtMin,
  fmtRange,
  fmtT,
  GF,
  jal,
  jfull,
  jlabel,
  minToTime,
  MONTHS,
  P,
  pad,
  today,
  toMin,
  WD
} from '../core/date.js';
import { B, catOf, ENERGY, habitCount, isHabitDone, isHabitSkipped, itemsOn, normB, plannedMin, S, safeUrl, sortItems } from '../core/state.js';
import { lsGet, markL } from '../core/storage.js';
import { I } from '../ui/icons.js';
import { composerHtml } from '../ui/composer.js';
import { recurLabel } from '../features/ux.js';
import { projectOf } from './projects-logbook.js';
import { pomoCard } from '../features/pomodoro.js';
import { pushChip, remChip } from '../features/reminders.js';

function greetingText() {
  const h = new Date().getHours();
  if (h >= 5 && h < 12) return 'صبح بخیر';
  if (h >= 12 && h < 16) return 'ظهر بخیر';
  if (h >= 16 && h < 20) return 'عصر بخیر';
  return 'شب بخیر';
}

export function ringSvg(p) {
  const c = 2 * Math.PI * 19;
  return `<svg class="ring" viewBox="0 0 46 46" aria-hidden="true"><circle class="bgc" cx="23" cy="23" r="19"/><circle class="fgc" cx="23" cy="23" r="19" stroke-dasharray="${c}" stroke-dashoffset="${
    c * (1 - p)
  }" transform="rotate(-90 23 23)"/></svg>`;
}

export function taskRow(t, opts = {}) {
  const c = catOf(t.cat);
  const sd = t.subs.filter((s) => s.d).length;
  const isUntimed = t.kind === 't' && !t.start && !t.done && !opts.overdue;
  const pr = projectOf(t.projId);
  const time = t.start
    ? (t.kind === 't'
        ? `<button type="button" class="chip chip-btn" data-act="qEditTime" title="تغییر سریع ساعت">${I.clock}${fmtRange(t.start, t.end)}</button>`
        : `<span class="chip">${I.clock}${fmtRange(t.start, t.end)}</span>`)
    : '';
  return `<div class="task${t.done ? ' done' : ''}${t.prio === 2 && !t.done ? ' is-hi' : ''}" style="--tc:${c.color}" data-id="${t.id}" data-date="${t.date}"${isUntimed ? ' data-untimed="1" draggable="true"' : ''}>
    ${isUntimed ? '<span class="drag-h" title="بکش برای جابه‌جایی یا رهاکردن روی تایم‌لاین" aria-hidden="true">⋮⋮</span>' : ''}
    <button class="chk" style="--c:${c.color}" data-act="toggle" aria-label="${t.done ? 'برگرداندن' : 'انجام شد'}: ${esc(t.title)}">${I.chk}</button>
    <div class="tbody" data-act="${t.kind === 't' ? 'edit' : 'toggle'}">
      <div class="ttl">${esc(t.title)}</div>
      <div class="meta">
        <span class="chip"><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</span>
        ${time}
        ${opts.showDate ? `<span class="chip">${WD[dow(t.date)]} ${jlabel(t.date)}</span>` : ''}
        ${remChip(t)}${pushChip(t)}
        ${(() => {
          const pm = plannedMin(t);
          if (pm && t.spent) {
            const over = t.spent > pm * 1.15;
            return `<span class="chip num pva${over ? ' over' : ''}" title="مقایسه زمان برنامه‌ریزی‌شده با واقعی">برنامه ${fmtMin(pm)} / واقعی ${fmtMin(t.spent)}</span>`;
          }
          return (t.est ? `<span class="chip num">${fmtMin(t.est)}</span>` : '') + (t.spent ? `<span class="chip num">تمرکز: ${fmtMin(t.spent)}</span>` : '');
        })()}
        ${
          t.energy && ENERGY[t.energy]
            ? (t.kind === 't'
                ? `<button type="button" class="chip chip-btn" data-act="qEditEnergy" title="تغییر سریع سطح کار"><i class="dot" style="background:${ENERGY[t.energy][1]}"></i>${ENERGY[t.energy][0]}</button>`
                : `<span class="chip"><i class="dot" style="background:${ENERGY[t.energy][1]}"></i>${ENERGY[t.energy][0]}</span>`)
            : ''
        }
        ${t.recur ? `<span class="chip">↻ ${esc(recurLabel(t.recur))}</span>` : ''}
        ${pr ? `<span class="chip"><i class="dot" style="background:${esc(pr.color || '#2F6FDB')}"></i>${esc(pr.name)}</span>` : ''}
        ${safeUrl(t.url) ? `<a class="chip linkchip" href="${esc(safeUrl(t.url))}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">لینک ↗</a>` : ''}
        ${t.subs.length ? `<span class="chip num">${fa(sd)}/${fa(t.subs.length)} زیرکار</span>` : ''}
        ${
          t.kind === 'dl'
            ? `<span class="tag hi">${esc(t.dtype)}</span>`
            : t.prio === 2
              ? '<span class="tag hi">مهم</span>'
              : t.prio === 0
                ? '<span class="tag">کم‌اهمیت</span>'
                : ''
        }
        ${t.kind === 'c' ? `<span class="chip">کلاس${t.room ? '، ' + esc(t.room) : ''}</span>` : ''}
        ${t.kind === 'r' ? `<span class="chip">${I.repeat.replace('class="i"', 'class="i" style="width:13px;height:13px"')}تکراری</span>` : ''}
        ${t.notes ? '<span class="chip">یادداشت دارد</span>' : ''}
        ${t.sample ? '<span class="tag smp">نمونه</span>' : ''}
      </div>
      ${
        t.subs.length && !t.done
          ? `<div class="subs">${t.subs
              .map(
                (s) =>
                  `<label><input type="checkbox" data-act="sub" data-sid="${s.id}" ${s.d ? 'checked' : ''}><span class="${
                    s.d ? 'sd' : ''
                  }">${esc(s.t)}</span></label>`
              )
              .join('')}</div>`
          : ''
      }
    </div>
    <div class="tact">
      ${opts.overdue ? `<button data-act="toToday" title="انتقال به امروز" aria-label="انتقال به امروز">${I.move}</button>` : ''}
      ${
        !t.done
          ? `<button data-act="pushTask" title="یادآور روی گوشی" aria-label="یادآور روی گوشی">${I.phone}</button><button data-act="focus" title="شروع تمرکز روی این کار" aria-label="شروع تمرکز">${I.play}</button>`
          : ''
      }
      ${t.kind === 't' && !t.done && !opts.overdue ? `<button data-act="tomorrow" title="انتقال به فردا" aria-label="انتقال به فردا">${I.move}</button>` : ''}
    </div>
  </div>`;
}

export function habitStreak(h, d) {
  let n = 0;
  let cur = d;
  if (!isHabitDone(h, cur) && !isHabitSkipped(h, cur)) cur = addD(cur, -1);
  for (let i = 0; i < 90; i++) {
    const k = bkey(cur);
    if (!S.B[k]) break;
    if (!h.days.includes(dow(cur)) || isHabitSkipped(h, cur)) {
      cur = addD(cur, -1);
      continue;
    }
    if (isHabitDone(h, cur)) {
      n++;
      cur = addD(cur, -1);
    } else break;
  }
  return n;
}

export function habitsCard(d) {
  const hs = S.settings.habits.filter((h) => h.days.includes(dow(d)));
  const doneCnt = hs.filter((h) => isHabitDone(h, d)).length;
  return `<details class="card side-det" data-card="hab"${S.cardOpen?.hab !== false ? ' open' : ''}>
    <summary class="side-sum"><h3>عادت‌های امروز<span class="sp num">${fa(doneCnt)} از ${fa(hs.length)}</span></h3></summary>
    ${
      hs.length
        ? `<div class="hab">${hs
            .map((h) => {
              const st = habitStreak(h, d);
              const done = isHabitDone(h, d);
              const skip = isHabitSkipped(h, d);
              const cnt = habitCount(h, d);
              return `<div class="hrow${skip ? ' skipped' : ''}">
                ${
                  h.type === 'num'
                    ? `<div class="hnum">
                        <button class="btn sm" data-act="habitNum" data-h="${h.id}" data-date="${d}" data-delta="-1" aria-label="کم کردن">−</button>
                        <span class="num${done ? ' ok' : ''}">${fa(cnt)}/${fa(h.goalNum || 1)}</span>
                        <button class="btn sm" data-act="habitNum" data-h="${h.id}" data-date="${d}" data-delta="1" aria-label="زیاد کردن">+</button>
                       </div>`
                    : `<button class="hbtn${done ? ' on' : ''}" data-act="habit" data-h="${h.id}" data-date="${d}" aria-label="${esc(h.name)}" aria-pressed="${done}">${I.chk}</button>`
                }
                <span class="hn">${esc(h.name)}${h.type === 'num' && h.unit ? ` <small class="muted">(${esc(h.unit)})</small>` : ''}</span>
                ${st ? `<span class="st num">${fa(st)} روز</span>` : ''}
                <button class="btn sm ghost hskip${skip ? ' on' : ''}" data-act="habitSkip" data-h="${h.id}" data-date="${d}" title="مرخصی بدون شکستن استریک">${skip ? 'مرخصی ✓' : 'مرخصی'}</button>
              </div>`;
            })
            .join('')}</div>`
        : '<div class="muted">عادتی برای امروز تعریف نشده. از تنظیمات اضافه کن.</div>'
    }
  </details>`;
}

/** Structured-style timeline with clickable free-time gaps and overlap conflict detection */
export function timelineCard(d, all) {
  const st = S.settings;
  const f = st.hours.from;
  const t = st.hours.to;
  const H = 44;
  const bl = all
    .filter((x) => x.start)
    .map((x) => {
      const s = toMin(x.start);
      let e = x.end ? toMin(x.end) : s + (x.est || 30);
      if (e <= s) e = s + 30;
      return { x, s, e, conflict: false };
    })
    .sort((a, b) => a.s - b.s);

  // Detect overlapping blocks and assign lanes
  const lanesEnd = [];
  let conflicts = 0;
  for (let i = 0; i < bl.length; i++) {
    const b = bl[i];
    for (let j = 0; j < i; j++) {
      if (bl[j].e > b.s && !bl[j].x.done && !b.x.done) {
        bl[j].conflict = true;
        b.conflict = true;
        conflicts++;
      }
    }
    let l = lanesEnd.findIndex((e) => e <= b.s);
    if (l < 0) {
      l = lanesEnd.length;
      lanesEnd.push(b.e);
    } else lanesEnd[l] = b.e;
    b.l = l;
  }
  const L = Math.max(1, lanesEnd.length);

  // Compute free gaps >= 45 minutes between busy spans (Structured style)
  const gaps = [];
  if (bl.length) {
    const merged = [];
    for (const b of bl) {
      const s = Math.max(f * 60, b.s);
      const e = Math.min(t * 60, b.e);
      if (e <= s) continue;
      if (!merged.length || s > merged[merged.length - 1][1]) merged.push([s, e]);
      else merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], e);
    }
    for (let i = 0; i < merged.length - 1; i++) {
      const gs = merged[i][1];
      const ge = merged[i + 1][0];
      if (ge - gs >= 45) gaps.push({ s: gs, e: ge });
    }
  }

  let hrs = '';
  for (let h = f; h < t; h++) hrs += `<div class="tl-h"><span class="num">${fa(pad(h))}:۰۰</span></div>`;

  const now = new Date();
  const nm = now.getHours() * 60 + now.getMinutes();
  const isTodayTl = d === today();
  const blocks = bl
    .map((b) => {
      const top = ((b.s - f * 60) / 60) * H;
      const h = Math.max(20, ((b.e - b.s) / 60) * H - 2);
      if (b.e < f * 60 || b.s > t * 60) return '';
      const c = catOf(b.x.cat).color;
      const isNow = isTodayTl && !b.x.done && nm >= b.s && nm < b.e;
      return `<div class="tl-b${b.x.done ? ' done' : ''}${b.conflict ? ' conflict' : ''}${isNow ? ' now-active' : ''}" style="--c:${c};top:${top}px;height:${h}px;inset-inline-start:${
        (b.l / L) * 100
      }%;width:calc(${100 / L}% - 4px)" data-id="${b.x.id}" data-date="${b.x.date}" data-act="${
        b.x.kind === 't' ? 'edit' : 'toggle'
      }" title="${esc(b.x.title)}"><b class="num">${fmtT(b.x.start)}</b> ${esc(b.x.title)}${b.x.kind === 't' ? '<span class="tl-res" title="بکش برای تغییر مدت زمان"></span>' : ''}</div>`;
    })
    .join('');

  const gapHtml = gaps
    .map((g) => {
      const top = ((g.s - f * 60) / 60) * H + 3;
      const h = Math.max(22, ((g.e - g.s) / 60) * H - 6);
      const startT = minToTime(g.s);
      const endT = minToTime(g.e);
      return `<button type="button" class="tl-gap num" style="top:${top}px;height:${h}px" data-act="fillGap" data-start="${startT}" data-end="${endT}" title="افزودن کار در این بازه آزاد">+ ${fmtMin(
        g.e - g.s
      )} وقت آزاد</button>`;
    })
    .join('');

  const nowLbl = fmtT(minToTime(nm));
  const nowL = isTodayTl && nm >= f * 60 && nm <= t * 60 ? `<div class="tl-now" id="tlNow" style="top:${((nm - f * 60) / 60) * H}px"><span class="tl-now-lbl num">${nowLbl}</span></div>` : '';

  const tpls = st.templates || [];
  return `<details class="card side-det" data-card="tl"${S.cardOpen?.tl !== false ? ' open' : ''}>
    <summary class="side-sum"><h3>برنامه‌ی ساعتی<span class="sp num">${conflicts ? '<span class="tag hi">تداخل زمانی</span> ' : ''}${fa(bl.length)} بلوک</span></h3></summary>
    <div class="tl-tools">
      <button type="button" class="btn sm pri" data-act="autoSched" title="چیدن خودکار کارهای بی‌زمان در فاصله‌های خالی">چیدمان خودکار</button>
      ${
        tpls.length
          ? `<select id="tplPick" class="tpl-sel" aria-label="اعمال الگوی روز">
              <option value="">اعمال الگوی روز…</option>
              ${tpls.map((tp) => `<option value="${esc(tp.id)}">${esc(tp.name)}</option>`).join('')}
            </select>`
          : ''
      }
      <button type="button" class="btn sm ghost" data-act="saveTpl" title="ذخیره برنامه زمان‌دار امروز به‌عنوان الگو">ذخیره الگو</button>
    </div>
    <div class="tl" id="tl"><div class="tl-inner" style="height:${(t - f) * H}px">${hrs}${gapHtml}${blocks}${nowL}</div></div>
  </details>`;
}

function examCountdownCard() {
  const t0 = today();
  const soon = (S.D.term.deadlines || [])
    .filter((x) => !x.done && !x.sample && x.date >= t0 && daysTo(x.date) <= 14)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 3);
  if (!soon.length) return '';
  return `<section class="card">
    <h3>روزشمار امتحان و ددلاین<span class="sp num">۱۴ روز آینده</span></h3>
    <div class="plist">${soon
      .map((x) => {
        const n = daysTo(x.date);
        return `<div class="prow"><div><b>${esc(x.title)}</b><small>${esc(x.type)}، ${WD[dow(x.date)]} ${jlabel(x.date)}</small></div><span class="cd ${dueCls(n)} num">${dueLabel(n)}</span></div>`;
      })
      .join('')}</div>
  </section>`;
}

export function vDay() {
  const d = S.cur;
  const j = jal(d);
  const st = S.settings;
  const all = itemsOn(d);
  const done = all.filter((x) => x.done).length;
  const foc = Object.values(B(d).focus[d] || {}).reduce((a, b) => a + b, 0);
  let items = all.filter((x) => S.filter === 'all' || x.cat === S.filter);
  if (S.hideDone) items = items.filter((x) => !x.done);
  sortItems(items);
  const isT = d === today();

  let over = [];
  if (isT && st.show.overdue !== false) {
    for (let i = 1; i <= 30; i++) {
      const p = addD(d, -i);
      const k = bkey(p);
      let b = S.B[k];
      if (!b) {
        const raw = lsGet(k);
        if (!raw) continue;
        b = S.B[k] = markL(normB(raw));
      }
      (b.tasks || []).filter((t) => t.date === p && !t.done).forEach((t) => over.push({ ...t, kind: 't' }));
    }
  }

  const timed = items.filter((x) => x.start);
  const untimed = items.filter((x) => !x.start);
  const listHtml = !items.length
    ? `<div class="empty empty-art">
        <svg class="empty-ico" viewBox="0 0 48 48" fill="none" aria-hidden="true"><circle cx="24" cy="24" r="20" stroke="currentColor" stroke-width="1.8" opacity=".25"/><path d="M16 24.5l5.5 5.5L33 18.5" stroke="var(--accent)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
        <b>${all.length ? 'همه‌ی کارهای این فیلتر انجام شده یا پنهان است' : 'امروز هنوز خالی و خلوت است'}</b>
        <p class="muted">${all.length ? 'فیلتر را عوض کن یا استراحت کن.' : 'اولین کار را در کادر بالا بنویس یا از دکمه + استفاده کن.'}</p>
      </div>`
    : `<div class="list">${
        st.sort === 'time' && timed.length && untimed.length
          ? `<div class="grp">زمان‌دار</div>${timed.map((t) => taskRow(t)).join('')}<div class="grp">بدون ساعت</div>${untimed
              .map((t) => taskRow(t))
              .join('')}`
          : items.map((t) => taskRow(t)).join('')
      }</div>`;

  return `<section class="dayhead" id="dayHead">
    <div class="dnum num">${fa(j.d)}</div>
    <div class="dmeta">
      ${
        isT
          ? `<div class="greet">${greetingText()} · <span class="muted">${
              all.length === 0
                ? 'روزت آماده برنامه‌ریزی است'
                : all.length === done
                  ? 'همه کارهای امروز انجام شد!'
                  : `${fa(all.length - done)} کار باقی‌مانده`
            }</span></div>`
          : ''
      }
      <div class="wd">${WD[dow(d)]}${isT ? ' <span class="tag" style="vertical-align:middle">امروز</span>' : ''}</div>
      <div class="mo">${MONTHS[j.m - 1]} ${fa(j.y)}، ${GF.format(P(d))}</div>
    </div>
    <div class="dnav">
      <button class="iconbtn" data-act="shift" data-n="-1" title="روز قبل" aria-label="روز قبل">${I.prev}</button>
      ${!isT ? '<button class="btn sm" data-act="today">امروز</button>' : ''}
      <button class="iconbtn" data-act="shift" data-n="1" title="روز بعد" aria-label="روز بعد">${I.next}</button>
      <div class="jdate-wrap" title="رفتن به تاریخ">
        <span class="jdate-btn num">${I.cal}<span>${jfull(d)}</span></span>
        <input type="date" id="jump" value="${d}" aria-label="رفتن به تاریخ">
      </div>
      ${isT ? `<button class="btn sm pri" data-act="nextOpen" title="پیشنهاد هوشمند یک کار برای الان">الان چیکار کنم؟</button>` : ''}
      <button class="btn sm${S.zen ? ' pri' : ''}" data-act="toggleZen" title="حالت خلوت (کلید Z)">${S.zen ? 'خروج از خلوت' : 'حالت خلوت'}</button>
      ${isT ? `<button class="btn sm" data-act="wizOpen" title="برنامه‌ریزی صبحگاهی و مرور شبانه">${I.sun}برنامه‌ریزی روز</button>` : ''}
      ${dow(d) === 5 ? `<button class="btn sm pri" data-act="wizOpen" data-m="weekly" title="مرور هفتگی عصر جمعه">مرور هفتگی</button>` : ''}
    </div>
    <div class="dstats">
      <div class="stat">${ringSvg(all.length ? done / all.length : 0)}<div><b class="num">${fa(done)} از ${fa(all.length)}</b><small>کار انجام شده</small></div></div>
      <div class="stat">${ringSvg(Math.min(1, foc / (st.focusGoal || 1)))}<div><b class="num">${fmtMin(foc)}</b><small>تمرکز از هدف ${fmtMin(st.focusGoal)}</small></div></div>
    </div>
    <div class="day-prog" aria-hidden="true"><i style="width:${all.length ? Math.round((done / all.length) * 100) : 0}%"></i></div>
  </section>
  ${(() => {
    const budget = st.energyBudget || 300;
    let heavy = 0;
    let totalPlanned = 0;
    all.filter((x) => !x.done).forEach((x) => {
      const m = plannedMin(x) || 30;
      totalPlanned += m;
      if (x.energy === 'high' || x.prio === 2) heavy += m;
    });
    const pct = Math.min(100, Math.round((heavy / budget) * 100));
    const over = heavy > budget;
    return `<div class="ebar${over ? ' over' : ''}${S.zen ? ' zen-hide' : ''}">
      <div class="ebar-top">
        <span><b>ظرفیت انرژی کارهای سنگین:</b> <span class="num">${fmtMin(heavy)}</span> از سقف <span class="num">${fmtMin(budget)}</span></span>
        <span class="muted num">کل کارهای باقیمانده: ${fmtMin(totalPlanned)}${over ? ' — هشدار: روزت بیش از حد سنگین است!' : ''}</span>
      </div>
      <div class="bar"><i style="width:${pct}%;background:${over ? 'var(--hi)' : 'var(--accent)'}"></i></div>
    </div>`;
  })()}
  <div class="daygrid${S.zen ? ' zen' : ''}">
    <div class="col-main">
      ${composerHtml(d)}
      <div class="qhint kbd-only">میانبرها: <span class="num ltr">۱۴:۰۰</span> یا <span class="num ltr">۹:۰۰-۱۱:۰۰</span>، <b>+۴۵د</b> مدت، <b>#نام‌دسته</b>، <b>!</b> مهم، <b>@فردا / @شنبه / @صندوق</b>، <b>#سبک/#سنگین</b> و لینک. کلید N برای نوشتن، ← و → جابه‌جایی روز.</div>
      <div class="filters" role="group" aria-label="فیلتر دسته">
        <button class="fchip" data-act="filter" data-c="all" aria-pressed="${S.filter === 'all'}">همه</button>
        ${st.cats
          .map((c) => `<button class="fchip" data-act="filter" data-c="${c.id}" aria-pressed="${S.filter === c.id}"><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</button>`)
          .join('')}
        <button class="fchip" data-act="hideDone" aria-pressed="${S.hideDone}">پنهان‌کردن انجام‌شده‌ها</button>
        <select id="sortSel" aria-label="مرتب‌سازی">
          <option value="time" ${st.sort === 'time' ? 'selected' : ''}>ترتیب: ساعت</option>
          <option value="prio" ${st.sort === 'prio' ? 'selected' : ''}>ترتیب: اهمیت</option>
          <option value="cat" ${st.sort === 'cat' ? 'selected' : ''}>ترتیب: دسته</option>
        </select>
      </div>
      ${
        over.length
          ? `<details class="card overdue"${over.length <= 5 ? ' open' : ''}>
              <summary class="over-sum">
                <span>از روزهای قبل مانده (<b class="num">${fa(over.length)}</b>)</span>
                <button type="button" class="btn sm" data-act="allToToday" onclick="event.preventDefault()">همه به امروز</button>
              </summary>
              <div class="list" style="border:0;margin-top:8px">${over
                .map((t) => taskRow(t, { overdue: true, showDate: true }))
                .join('')}</div>
            </details>`
          : ''
      }
      ${listHtml}
    </div>
    <aside class="col-side">
      ${examCountdownCard()}
      ${st.show.pomo ? pomoCard() : ''}
      ${st.show.timeline ? timelineCard(d, all) : ''}
      ${st.show.habits ? habitsCard(d) : ''}
      ${
        st.show.note
          ? `<details class="card side-det" data-card="note"${S.cardOpen?.note !== false ? ' open' : ''}><summary class="side-sum"><h3>یادداشت روز<span class="sp">مرور، ایده، حال‌وهوا</span></h3></summary><textarea class="note" id="note" placeholder="امروز چه یاد گرفتم؟ فردا چه چیزی را بهتر انجام بدهم؟">${esc(
              B(d).notes[d] || ''
            )}</textarea></details>`
          : ''
      }
    </aside>
  </div>`;
}
