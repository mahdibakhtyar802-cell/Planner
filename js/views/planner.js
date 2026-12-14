import {
  en,
  $,
  addD,
  bkey,
  clone,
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
  MONTHS,
  P,
  pad,
  rid,
  safeColor,
  today,
  toMin,
  WD,
  weekDates
} from '../core/date.js';
import { B, catOf, DLTYPES, INT, itemsOn, J, MOODS, S, subjOf } from '../core/state.js';
import { ensure, markDirty } from '../core/storage.js';
import { I } from '../ui/icons.js';
import { pLogbook, pProjects } from './projects-logbook.js';
import { drawPush, openPush, pushF } from '../features/reminders.js';

let editSubj = null;
let gFilter = 'active';
let gEdit = null;

export const docSample = () =>
  S.D.study.subjects.some((x) => x.sample) ||
  S.D.goals.goals.some((x) => x.sample) ||
  S.D.term.classes.some((x) => x.sample) ||
  S.D.term.deadlines.some((x) => x.sample);

export function clearDocSamples() {
  const st = S.D.study;
  const g = S.D.goals;
  const tm = S.D.term;
  const ch = {};
  const f = (arr, k) => {
    const n = arr.length;
    const r = arr.filter((x) => !x.sample);
    if (r.length !== n) ch[k] = 1;
    return r;
  };
  st.subjects = f(st.subjects, 'study');
  g.goals = f(g.goals, 'goals');
  tm.classes = f(tm.classes, 'term');
  tm.deadlines = f(tm.deadlines, 'term');
  if (ch.term && tm.name === 'ترم پاییز ۱۴۰۵') {
    tm.name = '';
    tm.start = '';
    tm.end = '';
  }
  for (const [k, b] of Object.entries(S.B)) {
    let c = false;
    for (const d in b.st) {
      const n = b.st[d].length;
      b.st[d] = b.st[d].filter((x) => !x.sample);
      if (n !== b.st[d].length) c = true;
    }
    if (c) markDirty(k);
  }
  Object.keys(ch).forEach((k) => markDirty(k));
}

export function setJ(d, path, v) {
  const b = B(d);
  b.jr = b.jr || {};
  const o = b.jr[d] || (b.jr[d] = J(d));
  const ps = path.split('.');
  let x = o;
  for (let i = 0; i < ps.length - 1; i++) {
    if (x[ps[i]] == null) x[ps[i]] = {};
    x = x[ps[i]];
  }
  x[ps[ps.length - 1]] = v;
  markDirty(bkey(d));
}

const glass = (on) =>
  `<svg viewBox="0 0 24 30" aria-hidden="true"><path d="M4 3h16l-2 24H6z" fill="${on ? 'var(--water)' : 'none'}" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

function sleepH(s) {
  if (!s.bed || !s.wake) return null;
  return (toMin(s.wake) - toMin(s.bed) + 1440) % 1440;
}

function pDay() {
  const d = S.cur;
  const j = J(d);
  const jd = jal(d);
  const st = S.settings;
  const isT = d === today();
  const items = itemsOn(d);
  const done = items.filter((x) => x.done).length;
  const foc = Object.values(B(d).focus[d] || {}).reduce((a, b) => a + b, 0);
  const hs = st.habits.filter((h) => h.days.includes(dow(d)));
  const hd = (B(d).habits[d] || []).filter((id) => hs.some((h) => h.id === id)).length;
  const wg = st.waterGoal || 8;
  const sh = sleepH(j.sleep);

  let hours = '';
  for (let h = st.hours.from; h < st.hours.to; h++) {
    const k = pad(h);
    const at = items.filter((x) => x.start && +x.start.slice(0, 2) === h);
    hours += `<div class="hr"><span class="num">${fa(k)}:۰۰</span><input data-j="plan.${k}" data-d="${d}" id="jp-${k}" value="${esc(
      j.plan[k] || ''
    )}" aria-label="برنامه‌ی ساعت ${fa(h)}" placeholder="${at.length ? '' : '…'}">${
      at.length ? `<div class="hrc">${at.map((x) => `<span class="chip"><i class="dot" style="background:${catOf(x.cat).color}"></i>${esc(x.title)}</span>`).join('')}</div>` : ''
    }</div>`;
  }

  return `<div class="pdhead">
      <button class="iconbtn" data-act="shift" data-n="-1" aria-label="روز قبل">${I.prev}</button>
      <div><b class="pdate">${WD[dow(d)]} ${fa(jd.d)} ${MONTHS[jd.m - 1]} ${fa(jd.y)}</b>${isT ? ' <span class="tag">امروز</span>' : ''}<div class="muted" style="font-size:.85em">${GF.format(
    P(d)
  )}</div></div>
      <button class="iconbtn" data-act="shift" data-n="1" aria-label="روز بعد">${I.next}</button>
      ${!isT ? '<button class="btn sm" data-act="today">امروز</button>' : ''}
      <div class="pdsum"><span class="num">کارها ${fa(done)}/${fa(items.length)}</span><span class="num">تمرکز ${fmtMin(foc)}</span><span class="num">عادت‌ها ${fa(hd)}/${fa(
    hs.length
  )}</span></div>
    </div>
    <div class="pdgrid">
      <div class="pcol">
        <section class="card"><h3>جمله‌ی امروز</h3><input class="bigin" id="j-fw" data-j="focusWord" data-d="${d}" value="${esc(j.focusWord)}" placeholder="امروز برای چه چیزی وقت می‌گذارم؟"></section>
        <section class="card">
          <h3>سه اولویت اصلی<span class="sp">اگر فقط همین سه تا انجام شوند، روز خوبی بوده</span></h3>
          <div class="top3">${j.top3
            .map(
              (x, i) =>
                `<label class="t3${x.d ? ' on' : ''}"><span class="t3n num">${fa(i + 1)}</span><input type="checkbox" data-j="top3.${i}.d" data-d="${d}" ${
                  x.d ? 'checked' : ''
                } aria-label="انجام شد"><input type="text" id="j-t3-${i}" data-j="top3.${i}.t" data-d="${d}" value="${esc(x.t)}" placeholder="${
                  ['مهم‌ترین کار روز', 'کار دوم', 'کار سوم'][i]
                }"></label>`
            )
            .join('')}</div>
          <button class="btn sm" data-act="t3ToTasks" data-date="${d}" style="margin-top:8px">${I.plus}افزودن اولویت‌ها به فهرست کارها</button>
        </section>
        <section class="card"><h3>برنامه‌ی ساعت‌به‌ساعت<span class="sp">کارهای ساعت‌دار کنار هر ساعت دیده می‌شوند</span></h3><div class="hours">${hours}</div></section>
        <section class="card"><h3>یادداشت آزاد</h3><textarea class="note" id="note" placeholder="ایده‌ها، چیزهایی که نباید فراموش کنم…">${esc(B(d).notes[d] || '')}</textarea></section>
      </div>
      <div class="pcol">
        <section class="card">
          <h3>حال و انرژی</h3>
          <div class="fld"><span>حال امروز</span><div class="moods">${MOODS.map(
            ([l, c], i) => `<button data-act="jset" data-j="mood" data-v="${i + 1}" data-d="${d}" style="--mc:${c}" aria-pressed="${j.mood === i + 1}">${l}</button>`
          ).join('')}</div></div>
          <div class="fld" style="margin-top:8px"><span>انرژی</span><div class="dots5">${[1, 2, 3, 4, 5]
            .map((i) => `<button data-act="jset" data-j="energy" data-v="${i}" data-d="${d}" class="${j.energy >= i ? 'on' : ''}" aria-label="انرژی ${fa(i)} از ۵"></button>`)
            .join('')}<small class="muted num">${j.energy ? fa(j.energy) + ' از ۵' : ''}</small></div></div>
        </section>
        <section class="card">
          <h3>خواب${sh != null ? `<span class="sp num">${fmtMin(sh)}</span>` : ''}</h3>
          <div class="row2"><label class="fld"><span>ساعت خواب دیشب</span><input type="time" data-j="sleep.bed" data-d="${d}" value="${j.sleep.bed}"></label><label class="fld"><span>ساعت بیداری</span><input type="time" data-j="sleep.wake" data-d="${d}" value="${j.sleep.wake}"></label></div>
          <div class="fld" style="margin-top:6px"><span>کیفیت خواب</span><div class="dots5">${[1, 2, 3, 4, 5]
            .map((i) => `<button data-act="jset" data-j="sleep.q" data-v="${i}" data-d="${d}" class="${j.sleep.q >= i ? 'on' : ''}" aria-label="کیفیت ${fa(i)} از ۵"></button>`)
            .join('')}</div></div>
        </section>
        <section class="card"><h3>آب<span class="sp num">${fa(j.water)} از ${fa(wg)} لیوان</span></h3><div class="water">${Array.from(
    { length: wg },
    (_, i) => `<button data-act="water" data-v="${i + 1}" data-d="${d}" aria-label="${fa(i + 1)} لیوان" class="${i < j.water ? 'on' : ''}">${glass(i < j.water)}</button>`
  ).join('')}</div></section>
        <section class="card">
          <h3>وعده‌ها و ورزش</h3>
          <div class="meals">
            ${[
              ['b', 'صبحانه'],
              ['l', 'ناهار'],
              ['d', 'شام'],
              ['s', 'میان‌وعده']
            ]
              .map(([k, l]) => `<label class="fld"><span>${l}</span><input data-j="meals.${k}" data-d="${d}" id="jm-${k}" value="${esc(j.meals[k])}"></label>`)
              .join('')}
            <label class="fld"><span>ورزش (دقیقه)</span><input type="number" min="0" data-j="ex.min" data-d="${d}" id="jx-m" value="${esc(j.ex.min)}"></label>
            <label class="fld"><span>نوع ورزش</span><input data-j="ex.type" data-d="${d}" id="jx-t" value="${esc(j.ex.type)}" placeholder="پیاده‌روی، باشگاه…"></label>
          </div>
        </section>
        <section class="card"><h3>شکرگزاری</h3>${j.grat
          .map((g, i) => `<input class="lined" id="jg-${i}" data-j="grat.${i}" data-d="${d}" value="${esc(g)}" placeholder="${fa(i + 1)}. بابت … قدردانم">`)
          .join('')}</section>
        <section class="card">
          <h3>مرور پایان روز</h3>
          <label class="fld"><span>بهترین اتفاق امروز</span><input id="jw" data-j="win" data-d="${d}" value="${esc(j.win)}"></label>
          <label class="fld"><span>چه یاد گرفتم؟</span><input id="jl" data-j="learn" data-d="${d}" value="${esc(j.learn)}"></label>
          <label class="fld"><span>فردا چه چیزی را بهتر انجام بدهم؟</span><input id="jb" data-j="better" data-d="${d}" value="${esc(j.better)}"></label>
        </section>
      </div>
    </div>`;
}

/* ---- study ---- */
const sm2Preview = (tp, q) => {
  const ease0 = tp.ease || 2.5;
  const iv0 = tp.interval || (tp.revs.length ? INT[Math.min(tp.revs.length - 1, INT.length - 1)] : 0);
  let ease = ease0;
  let iv = 1;
  if (q === 'hard') {
    ease = Math.max(1.3, ease0 - 0.2);
    iv = iv0 <= 1 ? 1 : Math.max(1, Math.round(iv0 * 1.2));
  } else if (q === 'good') {
    iv = iv0 === 0 ? 1 : iv0 === 1 ? 3 : Math.round(iv0 * ease0);
  } else {
    ease = Math.min(3.2, ease0 + 0.15);
    iv = iv0 === 0 ? 4 : Math.round(Math.max(3, iv0 * ease0 * 1.3));
  }
  return { ease: Math.round(ease * 100) / 100, interval: Math.min(180, Math.max(1, iv)) };
};

const topicDue = (tp) => {
  if (!tp.studied) return null;
  let d = tp.nextRev;
  if (!d) {
    if (tp.revs.length >= INT.length) return null;
    const last = tp.revs.length ? tp.revs[tp.revs.length - 1] : tp.studied;
    d = addD(last, INT[tp.revs.length]);
  }
  if (tp.snooze && tp.snooze > d) d = tp.snooze;
  return d;
};
const topicStatus = (tp) =>
  !tp.studied ? ['نخوانده', 's0'] : tp.revs.length === 0 ? ['خوانده‌شده', 's1'] : tp.revs.length >= INT.length ? ['تثبیت‌شده', 's3'] : ['مرور ' + fa(tp.revs.length), 's2'];
const sessOf = (ds) => ds.flatMap((d) => (B(d).st[d] || []).map((x) => ({ ...x, date: d })));
const pctOf = (n, c, w) => (n ? Math.round(((3 * c - w) / (3 * n)) * 100) : null);

/** Shovel + Anki inspired Adaptive Study Pace Advisor */
function studyPaceCard(st, exams, dueCount) {
  const unreadTopics = st.subjects.reduce((sum, s) => sum + s.topics.filter((tp) => !tp.studied).length, 0);
  const nextExam = exams[0];
  if (!nextExam && !unreadTopics) return '';
  const daysLeft = nextExam ? Math.max(1, daysTo(nextExam.date)) : 14;
  // Estimate 60 min per unread topic + 20 min per due review
  const neededMins = unreadTopics * 60 + dueCount * 20;
  const dailyPace = Math.ceil(neededMins / daysLeft);
  const urgent = dailyPace > 180;
  return `<section class="card">
    <h3>مشاور هوشمند بار مطالعاتی<span class="sp"><span class="tag ${urgent ? 'hi' : 'ok'}">${urgent ? 'فشرده' : 'متعادل'}</span></span></h3>
    <p style="margin:0;font-size:.9em" class="num">
      ${unreadTopics ? `<b>${fa(unreadTopics)} مبحث نخوانده</b>` : 'همه مباحث خوانده شده‌اند'}
      ${dueCount ? ` و <b>${fa(dueCount)} مرور امروز</b>` : ''} داری.
      ${nextExam ? `تا <b>${esc(nextExam.title)}</b> (${dueLabel(daysLeft)})` : 'برای دو هفته آینده'}،
      پیشنهاد روزانه: <b>${fmtMin(Math.max(30, dailyPace))}</b> مطالعه.
    </p>
  </section>`;
}

function subjCard(s, m) {
  const done = s.topics.filter((t) => t.studied).length;
  const tot = s.topics.length;
  const ed = editSubj === s.id;
  return `<div class="subj">
    <div class="subjh"><i class="dot" style="background:${s.color};width:12px;height:12px"></i><b>${esc(s.name)}</b>${s.sample ? '<span class="tag smp">نمونه</span>' : ''}
      <span class="muted num" style="margin-inline-start:auto;font-size:.85em">${fa(done)}/${fa(tot)} مبحث، ${fa((m / 60).toFixed(1))} ساعت این هفته</span>
      <button class="iconbtn" style="height:30px;min-width:30px" data-act="editSubj" data-s="${s.id}" aria-label="ویرایش درس">${ed ? I.chk : I.gear}</button>
    </div>
    <div class="bar"><i style="width:${tot ? (done / tot) * 100 : 0}%;background:${s.color}"></i></div>
    ${
      ed
        ? `<div class="lrow" style="margin-top:8px"><input type="color" data-sf="color" data-s="${s.id}" value="${s.color}" aria-label="رنگ"><input type="text" data-sf="name" data-s="${
            s.id
          }" value="${esc(s.name)}" aria-label="نام درس"><label class="muted">هدف هفتگی <input type="number" min="0" data-sf="target" data-s="${s.id}" value="${
            s.target || 0
          }" style="width:56px"> ساعت</label><button class="btn sm danger" data-act="delSubj" data-s="${s.id}">${I.trash}حذف درس</button></div>`
        : ''
    }
    <div class="topics">${s.topics
      .map((tp) => {
        const [l, c] = topicStatus(tp);
        const d = topicDue(tp);
        return `<div class="topic"><span class="st ${c}">${l}</span><span class="tpn">${esc(tp.t)}</span>${
          d ? `<small class="muted num">مرور بعدی: ${d <= today() ? 'امروز' : jlabel(d)}</small>` : ''
        }${!tp.studied ? `<button class="btn sm" data-act="topicRead" data-s="${s.id}" data-t="${tp.id}">خواندم</button>` : ''}<button class="x" data-act="topicDel" data-s="${
          s.id
        }" data-t="${tp.id}" aria-label="حذف مبحث">${I.x}</button></div>`;
      })
      .join('')}</div>
    <input class="wadd addtopic" data-s="${s.id}" id="at-${s.id}" placeholder="+ مبحث تازه و Enter" aria-label="مبحث تازه برای ${esc(s.name)}">
  </div>`;
}

function pStudy() {
  const st = S.D.study;
  const ds = weekDates(S.cur, S.settings.weekStart);
  const t0 = today();
  const ss = sessOf(ds);
  const mins = ss.reduce((a, x) => a + (+x.min || 0), 0);
  const tn = ss.reduce((a, x) => a + (+x.n || 0), 0);
  const tc = ss.reduce((a, x) => a + (+x.c || 0), 0);
  const tw = ss.reduce((a, x) => a + (+x.w || 0), 0);
  const pc = pctOf(tn, tc, tw);
  const due = [];
  st.subjects.forEach((s) =>
    s.topics.forEach((tp) => {
      const d = topicDue(tp);
      if (d && d <= t0) due.push({ s, tp, d });
    })
  );
  due.sort((a, b) => a.d.localeCompare(b.d));
  const exams = S.D.term.deadlines
    .filter((x) => !x.done && x.date >= t0 && ['امتحان', 'میان‌ترم', 'کوئیز'].includes(x.type))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5);
  const bySub = {};
  ss.forEach((x) => (bySub[x.subj] = (bySub[x.subj] || 0) + (+x.min || 0)));
  const goalM = (st.weekGoal || 0) * 60;
  const subjOpts = st.subjects.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('');

  return `<div class="weekhead">
      <h2 style="font-size:24px">${jlabel(ds[0])} تا ${jlabel(ds[6])}</h2>
      <div class="dnav" style="margin-inline-start:auto">
        <button class="iconbtn" data-act="shift" data-n="-7" aria-label="هفته قبل">${I.prev}</button>
        <button class="btn sm" data-act="today">این هفته</button>
        <button class="iconbtn" data-act="shift" data-n="7" aria-label="هفته بعد">${I.next}</button>
      </div>
    </div>
    <div class="sgrid">
      <div class="card kpi"><small>ساعت مطالعه‌ی هفته</small><b class="num">${fa((mins / 60).toFixed(1))}<span class="muted" style="font-size:.5em"> از ${fa(
    st.weekGoal || 0
  )}</span></b><div class="bar" style="margin-top:6px"><i style="width:${goalM ? Math.min(100, (mins / goalM) * 100) : 0}%"></i></div></div>
      <div class="card kpi"><small>تست‌های زده‌شده</small><b class="num">${fa(tn)}</b><small class="num">${fa(tc)} درست، ${fa(tw)} غلط</small></div>
      <div class="card kpi"><small>درصد (با نمره‌ی منفی)</small><b class="num">${pc == null ? '–' : fa(pc) + '٪'}</b><small class="num">${
    tc + tw ? 'دقت پاسخ‌ها ' + fa(Math.round((tc / (tc + tw)) * 100)) + '٪' : ''
  }</small></div>
      <div class="card kpi"><small>مرورهای امروز</small><b class="num">${fa(due.length)}</b><small>با روش مرور فاصله‌دار</small></div>
    </div>
    <div class="pdgrid">
      <div class="pcol">
        <section class="card"><h3>ثبت جلسه‌ی مطالعه</h3>${
          st.subjects.length
            ? `<form id="sessForm" class="sform">
                <label class="fld"><span>درس</span><select id="s-subj">${subjOpts}</select></label>
                <label class="fld"><span>مبحث</span><input id="s-topic" list="s-topics" placeholder="مثلاً اندام فوقانی"><datalist id="s-topics">${st.subjects
                  .flatMap((s) => s.topics.map((tp) => `<option value="${esc(tp.t)}">${esc(s.name)}</option>`))
                  .join('')}</datalist></label>
                <label class="fld"><span>تاریخ</span><input type="date" id="s-date" value="${ds.includes(t0) ? t0 : S.cur}"></label>
                <label class="fld"><span>مدت (دقیقه)</span><input type="number" min="1" id="s-min" value="60"></label>
                <label class="fld"><span>تعداد تست</span><input type="number" min="0" id="s-n" placeholder="۰"></label>
                <label class="fld"><span>درست</span><input type="number" min="0" id="s-c" placeholder="۰"></label>
                <label class="fld"><span>غلط</span><input type="number" min="0" id="s-w" placeholder="۰"></label>
                <label class="fld wide"><span>یادداشت</span><input id="s-note" placeholder="نکته‌های مهم، اشکال‌ها…"></label>
                <button class="btn pri" type="submit">${I.plus}ثبت جلسه</button>
              </form><p class="muted" style="margin:6px 0 0;font-size:.82em">مبحث نخوانده خودکار «خوانده‌شده» می‌شود و مرور فاصله‌دارش زمان‌بندی می‌گردد.</p>`
            : '<div class="muted">اول یک درس در بخش «درس‌ها و مباحث» اضافه کن.</div>'
        }</section>
        <section class="card"><h3>جلسه‌های این هفته<span class="sp num">${fa(ss.length)} جلسه</span></h3>${
          ss.length
            ? `<div style="overflow-x:auto"><table class="ht"><thead><tr><th>روز</th><th>درس</th><th>مبحث</th><th>مدت</th><th>تست</th><th>درصد</th><th></th></tr></thead><tbody>
                ${ss
                  .sort((a, b) => b.date.localeCompare(a.date))
                  .map((x) => {
                    const s = subjOf(x.subj);
                    const p = pctOf(+x.n, +x.c, +x.w);
                    return `<tr><td>${WD[dow(x.date)]}</td><td><i class="dot" style="background:${s.color}"></i> ${esc(s.name)}</td><td>${esc(x.topic || '–')}${
                      x.note ? `<br><small class="muted">${esc(x.note)}</small>` : ''
                    }${x.sample ? ' <span class="tag smp">نمونه</span>' : ''}</td><td class="num">${fa(x.min)}′</td><td class="num">${x.n ? fa(x.n) : '–'}</td><td class="num">${
                      p == null ? '–' : fa(p) + '٪'
                    }</td><td><button class="iconbtn" style="height:28px;min-width:28px" data-act="delSess" data-date="${x.date}" data-sid="${x.id}" aria-label="حذف جلسه">${
                      I.x
                    }</button></td></tr>`;
                  })
                  .join('')}
              </tbody></table></div>`
            : '<div class="muted">این هفته هنوز جلسه‌ای ثبت نشده.</div>'
        }</section>
        <section class="card">
          <h3>درس‌ها و مباحث<span class="sp"><label class="muted" style="font-size:.95em">هدف هفتگی: <input type="number" min="0" id="s-wg" data-sw="weekGoal" value="${
            st.weekGoal || 0
          }" style="width:58px;border:1px solid var(--line);background:var(--bg);border-radius:8px;padding:2px 6px"> ساعت</label></span></h3>
          <div class="subjs">${st.subjects.map((s) => subjCard(s, bySub[s.id] || 0)).join('')}</div>
          <form id="subjForm" class="qadd" style="margin-top:10px"><input id="subj-new" placeholder="نام درس تازه، مثلاً بافت‌شناسی" aria-label="نام درس تازه"><button class="btn" type="submit">${
            I.plus
          }درس تازه</button></form>
          ${
            S.D.term.classes.some((c) => !c.sample && !st.subjects.some((s) => s.name === c.title))
              ? '<button class="btn sm" data-act="studyFromTerm" style="margin-top:8px">ساختن درس‌ها از کلاس‌های ترم</button>'
              : ''
          }
        </section>
      </div>
      <div class="pcol">
        ${studyPaceCard(st, exams, due.length)}
        <section class="card"><h3>مرورهای امروز (الگوریتم هوشمند SM-2)<span class="sp">${fa(due.length)} مبحث</span></h3>${
          due.length
            ? `<div class="plist">${due
                .map(({ s, tp, d }) => {
                  const pH = sm2Preview(tp, 'hard').interval;
                  const pG = sm2Preview(tp, 'good').interval;
                  const pE = sm2Preview(tp, 'easy').interval;
                  return `<div class="prow sm2-row"><i class="dot" style="background:${s.color}"></i><div><b>${esc(tp.t)}</b><small>${esc(s.name)}، مرور شماره ${fa(tp.revs.length + 1)}${
                    d < t0 ? '، ' + dueLabel(daysTo(d)) : ''
                  }</small></div><div class="sm2-btns"><button class="btn sm" data-act="revDone" data-q="hard" data-s="${s.id}" data-t="${tp.id}">سخت <small class="num">(${fa(pH)}ر)</small></button><button class="btn sm pri" data-act="revDone" data-q="good" data-s="${s.id}" data-t="${tp.id}">معمولی <small class="num">(${fa(pG)}ر)</small></button><button class="btn sm" data-act="revDone" data-q="easy" data-s="${s.id}" data-t="${tp.id}">آسان <small class="num">(${fa(pE)}ر)</small></button></div></div>`;
                })
                .join('')}</div>`
            : '<div class="muted">مروری برای امروز نمانده.</div>'
        }</section>
        <section class="card"><h3>امتحان‌های پیش رو</h3>${
          exams.length
            ? `<div class="plist">${exams
                .map((x) => {
                  const n = daysTo(x.date);
                  return `<div class="prow"><div><b>${esc(x.title)}</b><small>${esc(x.type)}، ${WD[dow(x.date)]} ${jlabel(x.date)}</small></div><span class="cd ${dueCls(n)} num">${dueLabel(
                    n
                  )}</span></div>`;
                })
                .join('')}</div>`
            : '<div class="muted">امتحانی در برنامه‌ی ترم ثبت نشده.</div>'
        }</section>
        <section class="card"><h3>زمان مطالعه به تفکیک درس</h3>${
          st.subjects.length
            ? st.subjects
                .map((s) => {
                  const m = bySub[s.id] || 0;
                  const tg = (s.target || 0) * 60;
                  const mx = Math.max(tg, m, 1);
                  return `<div class="hbar"><span><i class="dot" style="background:${s.color}"></i> ${esc(s.name)}</span><div class="tr"><i style="width:${
                    (m / mx) * 100
                  }%;background:${s.color}"></i>${tg ? `<b class="tgt" style="inset-inline-start:${(tg / mx) * 100}%" title="هدف"></b>` : ''}</div><span class="num muted">${fa(
                    (m / 60).toFixed(1)
                  )}/${fa(s.target || 0)} ساعت</span></div>`;
                })
                .join('')
            : '<div class="muted">درسی تعریف نشده.</div>'
        }</section>
      </div>
    </div>`;
}

/* ---- goals ---- */
const gProg = (g) => (g.mode === 'num' ? (g.target ? Math.min(1, (+g.current || 0) / g.target) : 0) : g.ms.length ? g.ms.filter((m) => m.d).length / g.ms.length : 0);
function bigRing(p, c) {
  const r = 24;
  const C = 2 * Math.PI * r;
  return `<svg class="gring" viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="${r}" stroke="var(--surface-2)"/><circle cx="30" cy="30" r="${r}" stroke="${c}" stroke-dasharray="${C}" stroke-dashoffset="${
    C * (1 - p)
  }" transform="rotate(-90 30 30)" stroke-linecap="round"/><text x="30" y="35" text-anchor="middle" font-size="14" font-weight="800" fill="var(--ink)">${fa(Math.round(p * 100))}٪</text></svg>`;
}

function goalCard(g) {
  const c = catOf(g.cat);
  const p = gProg(g);
  const n = g.deadline ? daysTo(g.deadline) : null;
  return `<article class="gcard${g.done ? ' gdone' : ''}">
    <div class="gtop">${bigRing(p, c.color)}<div style="min-width:0;flex:1"><h3 class="gt">${esc(g.title)}</h3>
      <div class="meta"><span class="chip"><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</span>${
    g.deadline ? `<span class="chip num">ددلاین ${jlabel(g.deadline)}</span><span class="cd ${g.done ? '' : dueCls(n)} num">${g.done ? 'انجام شد' : dueLabel(n)}</span>` : ''
  }${g.sample ? '<span class="tag smp">نمونه</span>' : ''}</div></div></div>
    ${g.why ? `<p class="gwhy">${esc(g.why)}</p>` : ''}
    ${
      g.mode === 'num'
        ? `<div class="gnum"><button class="iconbtn" data-act="gnum" data-g="${g.id}" data-n="-1" aria-label="کم کردن">−</button><b class="num">${fa(+g.current || 0)} از ${fa(g.target)} ${esc(
            g.unit
          )}</b><button class="iconbtn" data-act="gnum" data-g="${g.id}" data-n="1" aria-label="اضافه کردن">${I.plus}</button></div>`
        : `<div class="gms">${
            g.ms
              .map(
                (m) =>
                  `<button class="gm${m.d ? ' on' : ''}" data-act="gms" data-g="${g.id}" data-m="${m.id}" aria-pressed="${m.d}"><span class="hbtn${m.d ? ' on' : ''}">${
                    I.chk
                  }</span><span>${esc(m.t)}</span></button>`
              )
              .join('') || '<span class="muted">گامی تعریف نشده.</span>'
          }</div>`
    }
    ${g.notes ? `<p class="muted" style="margin:0;font-size:.88em;white-space:pre-wrap">${esc(g.notes)}</p>` : ''}
    <div class="gact"><button class="btn sm" data-act="goalEdit" data-g="${g.id}">ویرایش</button>${
    !g.done && g.mode === 'ms' && g.ms.some((m) => !m.d) ? `<button class="btn sm" data-act="gToday" data-g="${g.id}">گام بعدی به کارهای امروز</button>` : ''
  }<button class="btn sm ${g.done ? '' : 'pri'}" data-act="gDone" data-g="${g.id}">${g.done ? 'برگرداندن به جریان' : 'به نتیجه رسید'}</button></div>
  </article>`;
}

function pGoals() {
  const gs = S.D.goals.goals;
  const act = gs.filter((g) => !g.done);
  const list = (gFilter === 'active' ? act : gs.filter((g) => g.done)).slice().sort((a, b) => (a.deadline || '9').localeCompare(b.deadline || '9'));
  const avg = act.length ? Math.round((act.reduce((a, g) => a + gProg(g), 0) / act.length) * 100) : 0;
  const near = act.filter((g) => g.deadline && g.deadline >= today()).sort((a, b) => a.deadline.localeCompare(b.deadline))[0];
  return `<div class="sgrid">
      <div class="card kpi"><small>هدف‌های فعال</small><b class="num">${fa(act.length)}</b></div>
      <div class="card kpi"><small>میانگین پیشرفت</small><b class="num">${fa(avg)}٪</b></div>
      <div class="card kpi"><small>نزدیک‌ترین ددلاین</small><b style="font-size:1.1em">${near ? esc(near.title) : '–'}</b><small class="num">${near ? dueLabel(daysTo(near.deadline)) : ''}</small></div>
      <div class="card kpi"><small>به نتیجه رسیده</small><b class="num">${fa(gs.filter((g) => g.done).length)}</b></div>
    </div>
    <div class="filters" style="margin-bottom:12px">
      <button class="fchip" data-act="gfilter" data-v="active" aria-pressed="${gFilter === 'active'}">در جریان</button>
      <button class="fchip" data-act="gfilter" data-v="done" aria-pressed="${gFilter === 'done'}">به نتیجه رسیده</button>
      <button class="btn pri sm" data-act="goalNew" style="margin-inline-start:auto">${I.plus}هدف یا پروژه‌ی تازه</button>
    </div>
    ${list.length ? `<div class="ggrid">${list.map(goalCard).join('')}</div>` : `<div class="empty">${gFilter === 'active' ? 'هنوز هدفی نساخته‌ای.' : 'هنوز هدفی به نتیجه نرسیده.'}</div>`}`;
}

/* ---- term ---- */
function pTerm() {
  const tm = S.D.term;
  const t0 = today();
  const ws = S.settings.weekStart;
  const order = [0, 1, 2, 3, 4, 5, 6].map((i) => (ws + i) % 7);
  let prog = '';
  if (tm.start && tm.end && tm.end > tm.start) {
    const tot = daysTo(tm.end) - daysTo(tm.start);
    const el = Math.min(tot, Math.max(0, -daysTo(tm.start)));
    const wk = Math.floor(el / 7) + 1;
    const wt = Math.ceil(tot / 7);
    prog = `<div class="tprog"><div class="bar" style="height:8px"><i style="width:${(el / tot) * 100}%"></i></div><span class="num muted">${
      t0 < tm.start ? 'ترم ' + dueLabel(daysTo(tm.start)) + ' شروع می‌شود' : t0 > tm.end ? 'ترم تمام شده' : 'هفته‌ی ' + fa(wk) + ' از ' + fa(wt) + '، ' + fa(daysTo(tm.end)) + ' روز تا پایان ترم'
    }</span></div>`;
  }
  const cls = tm.classes;
  let h0 = 8;
  let h1 = 18;
  cls.forEach((c) => {
    if (c.start) h0 = Math.min(h0, +c.start.slice(0, 2));
    if (c.end) h1 = Math.max(h1, Math.ceil(toMin(c.end) / 60));
  });
  const H = 46;
  const showDays = order.filter((w) => w !== 5 || cls.some((c) => c.day === 5));
  const col = (w) =>
    `<div class="ttcol" style="height:${(h1 - h0) * H}px;--hh:${H}px">${cls
      .filter((c) => c.day === w)
      .map((c) => {
        const s = toMin(c.start);
        const e = toMin(c.end) || s + 60;
        return `<button class="ttb" style="--c:${safeColor(c.color)};top:${((s - h0 * 60) / 60) * H}px;height:${Math.max(26, ((e - s) / 60) * H - 3)}px" data-act="classEdit" data-id="${
          c.id
        }"><b>${esc(c.title)}</b><span>${fmtRange(c.start, c.end)}</span>${c.room ? `<span>${esc(c.room)}</span>` : ''}</button>`;
      })
      .join('')}</div>`;
  const up = tm.deadlines.filter((x) => !x.done && x.date >= t0).sort((a, b) => a.date.localeCompare(b.date));
  const past = tm.deadlines.filter((x) => x.done || x.date < t0).sort((a, b) => b.date.localeCompare(a.date));
  const dlRow = (x) => {
    const n = daysTo(x.date);
    return `<div class="prow dl${x.done ? ' done' : ''}"><button class="hbtn${x.done ? ' on' : ''}" data-act="dlDone" data-id="${x.id}" aria-pressed="${!!x.done}" aria-label="انجام شد">${
      I.chk
    }</button><div><b>${esc(x.title)}</b><small>${esc(x.type)}${x.course ? '، ' + esc(x.course) : ''}، ${WD[dow(x.date)]} ${jlabel(x.date)}${
      x.time ? ' ساعت ' + fmtT(x.time) : ''
    }${x.sample ? '، نمونه' : ''}</small></div>${x.done ? '' : `<span class="cd ${dueCls(n)} num">${dueLabel(n)}</span>`}<button class="iconbtn" style="height:30px;min-width:30px" data-act="dlPush" data-id="${
      x.id
    }" title="یادآور روی گوشی" aria-label="یادآور روی گوشی">${I.phone}</button><button class="iconbtn" style="height:30px;min-width:30px" data-act="dlDel" data-id="${x.id}" aria-label="حذف">${
      I.x
    }</button></div>`;
  };

  const archs = Array.isArray(tm.archives) ? tm.archives : [];
  return `<section class="card" style="margin-bottom:16px">
      <div class="term-bar">
        <div class="term-sw">
          <label for="termSwitch" class="muted">ترم فعال:</label>
          <select id="termSwitch" aria-label="انتخاب یا جابه‌جایی بین ترم‌ها">
            <option value="__active" selected>${esc(tm.name || 'ترم فعلی')} (فعال)</option>
            ${archs
              .map(
                (a) =>
                  `<option value="${esc(a.id)}">${esc(a.name || 'ترم بدون نام')} (${fa((a.classes || []).length)} کلاس — آرشیو)</option>`
              )
              .join('')}
          </select>
        </div>
        <div class="term-acts">
          <button type="button" class="btn sm pri" data-act="termNew">${I.plus}شروع ترم جدید</button>
          ${archs.length ? `<button type="button" class="btn sm ghost" data-act="termDelArch" title="حذف یک ترم از آرشیو">مدیریت آرشیو (${fa(archs.length)})</button>` : ''}
        </div>
      </div>
      <div class="termh">
        <label class="fld"><span>نام ترم</span><input id="tm-name" data-tf="name" value="${esc(tm.name)}" placeholder="مثلاً ترم ۳ علوم پایه"></label>
        <div class="fld"><span>شروع</span><div class="jdate-wrap" style="width:100%"><span class="jdate-btn num" style="width:100%">${I.cal}<span>${jfull(tm.start)}</span></span><input type="date" id="tm-start" data-tf="start" value="${tm.start}"></div></div>
        <div class="fld"><span>پایان</span><div class="jdate-wrap" style="width:100%"><span class="jdate-btn num" style="width:100%">${I.cal}<span>${jfull(tm.end)}</span></span><input type="date" id="tm-end" data-tf="end" value="${tm.end}"></div></div>
        <label class="toggle" style="align-self:end"><span>نمایش کلاس‌ها و ددلاین‌ها در نمای روز</span><input type="checkbox" data-tf="showInDay" ${tm.showInDay !== false ? 'checked' : ''}></label>
      </div>
      ${prog}
    </section>
    <div class="pdgrid wide">
      <section class="card" style="min-width:0">
        <h3>برنامه‌ی هفتگی کلاس‌ها<span class="sp" style="display:flex;gap:6px"><button class="btn sm" data-act="classBulkOpen">ورود دسته‌جمعی</button><button class="btn sm pri" data-act="classNew">${I.plus}کلاس تازه</button></span></h3>
        ${
          cls.length
            ? `<div class="ttscroll"><div class="tt" style="grid-template-columns:44px repeat(${showDays.length},minmax(104px,1fr))">
                <div></div>${showDays.map((w) => `<div class="tthd${w === dow(t0) ? ' now' : ''}">${WD[w]}</div>`).join('')}
                <div class="tttime" style="height:${(h1 - h0) * H}px">${Array.from(
                { length: h1 - h0 },
                (_, i) => `<span class="num" style="top:${i * H}px">${fa(pad(h0 + i))}:۰۰</span>`
              ).join('')}</div>
                ${showDays.map(col).join('')}
              </div></div>`
            : '<div class="empty">کلاسی ثبت نشده. با «کلاس تازه» برنامه‌ی هفتگی ترم را بساز.</div>'
        }
      </section>
      <section class="card" style="min-width:0">
        <h3>امتحان‌ها و ددلاین‌ها<span class="sp num">${fa(up.length)} پیش رو</span></h3>
        <form id="dlForm" class="dlform">
          <input id="dl-title" placeholder="عنوان، مثلاً میان‌ترم آناتومی" aria-label="عنوان" required>
          <select id="dl-type" aria-label="نوع">${DLTYPES.map((x) => `<option>${x}</option>`).join('')}</select>
          <input type="date" id="dl-date" value="${addD(t0, 7)}" aria-label="تاریخ" required>
          <input type="time" id="dl-time" aria-label="ساعت (اختیاری)">
          <input id="dl-course" list="dl-courses" placeholder="درس (اختیاری)" aria-label="درس">
          <datalist id="dl-courses">${[...new Set(cls.map((c) => c.title))].map((t) => `<option value="${esc(t)}">`).join('')}</datalist>
          <button class="btn pri" type="submit">${I.plus}افزودن</button>
        </form>
        <div class="plist" style="margin-top:10px">${up.map(dlRow).join('') || '<div class="muted">موردی پیش رو نیست.</div>'}</div>
        ${past.length ? `<details style="margin-top:10px"><summary class="muted">گذشته و انجام‌شده (${fa(past.length)})</summary><div class="plist" style="margin-top:8px">${past.map(dlRow).join('')}</div></details>` : ''}
      </section>
    </div>`;
}

export function vPlan() {
  const tabs = [
    ['day', 'روزانه'],
    ['projects', 'پروژه‌ها'],
    ['study', 'مطالعه'],
    ['goals', 'هدف‌ها'],
    ['term', 'ترم'],
    ['logbook', 'انجام‌شده‌ها']
  ];
  return `<div class="weekhead"><h2>پلنر</h2><nav class="tabs ptabs" aria-label="بخش‌های پلنر">${tabs
    .map(([k, l]) => `<button data-act="ptab" data-v="${k}" aria-pressed="${S.ptab === k}">${l}</button>`)
    .join('')}</nav></div>
    ${
      docSample() && S.ptab !== 'day'
        ? '<div class="banner"><p>درس‌ها، هدف‌ها و برنامه‌ی ترمی که اینجا می‌بینی نمونه‌اند. هرچه بخواهی ویرایش کن یا همه را یکجا پاک کن.</p><button class="btn sm" data-act="clearDocSample">حذف نمونه‌های پلنر</button></div>'
        : ''
    }
    ${S.ptab === 'projects' ? pProjects() : S.ptab === 'logbook' ? pLogbook() : S.ptab === 'study' ? pStudy() : S.ptab === 'goals' ? pGoals() : S.ptab === 'term' ? pTerm() : pDay()}`;
}

/* ---- goal & class dialog ---- */
function drawG() {
  const o = gEdit.o;
  const st = S.settings;
  let body;
  let title;
  if (gEdit.type === 'goal') {
    title = o.id ? 'ویرایش هدف' : 'هدف یا پروژه‌ی تازه';
    body = `<label class="fld"><span>عنوان</span><input id="g-title" value="${esc(o.title)}" required placeholder="مثلاً قبولی در امتحان علوم پایه"></label>
      <label class="fld"><span>چرا برایم مهم است؟</span><input id="g-why" value="${esc(o.why)}"></label>
      <div class="row2"><label class="fld"><span>دسته</span><select id="g-cat">${st.cats
        .map((c) => `<option value="${c.id}" ${o.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`)
        .join('')}</select></label><label class="fld"><span>ددلاین</span><input type="date" id="g-dl" value="${o.deadline}"></label></div>
      <div class="fld"><span>نحوه‌ی سنجش پیشرفت</span><div class="seg"><button type="button" data-act="gmode" data-v="ms" aria-pressed="${o.mode === 'ms'}">با گام‌ها</button><button type="button" data-act="gmode" data-v="num" aria-pressed="${
      o.mode === 'num'
    }">با عدد</button></div></div>
      ${
        o.mode === 'ms'
          ? `<label class="fld"><span>گام‌ها (هر خط یک گام)</span><textarea id="g-ms" style="min-height:120px">${esc(o.ms.map((m) => m.t).join('\n'))}</textarea></label>`
          : `<div class="row2"><label class="fld"><span>مقدار فعلی</span><input type="number" min="0" id="g-cur" value="${o.current}"></label><label class="fld"><span>هدف</span><input type="number" min="1" id="g-tgt" value="${o.target}"></label><label class="fld"><span>واحد</span><input id="g-unit" value="${esc(
              o.unit
            )}"></label></div>`
      }
      <label class="fld"><span>یادداشت</span><textarea id="g-notes">${esc(o.notes || '')}</textarea></label>`;
  } else {
    title = o.id ? 'ویرایش کلاس' : 'کلاس تازه';
    body = `<label class="fld"><span>نام درس / کلاس</span><input id="c-title" value="${esc(o.title)}" required></label>
      <div class="row2"><label class="fld"><span>روز</span><select id="c-day">${[6, 0, 1, 2, 3, 4, 5]
        .map((w) => `<option value="${w}" ${o.day === w ? 'selected' : ''}>${WD[w]}</option>`)
        .join('')}</select></label><label class="fld"><span>شروع</span><input type="time" id="c-start" value="${o.start}" required></label><label class="fld"><span>پایان</span><input type="time" id="c-end" value="${
      o.end
    }" required></label></div>
      <div class="row2"><label class="fld"><span>مکان</span><input id="c-room" value="${esc(o.room)}"></label><label class="fld"><span>استاد</span><input id="c-teacher" value="${esc(o.teacher)}"></label></div>
      <div class="row2"><label class="fld"><span>دسته</span><select id="c-cat">${st.cats
        .map((c) => `<option value="${c.id}" ${o.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`)
        .join('')}</select></label><label class="fld"><span>رنگ</span><input type="color" id="c-color" value="${safeColor(o.color)}" style="height:38px;padding:2px"></label></div>`;
  }
  $('#gDlg').innerHTML = `<form class="dlg" id="gForm"><header><h2>${title}</h2><button type="button" class="iconbtn" data-act="gClose" aria-label="بستن">${I.x}</button></header><div class="body">${body}</div>
    <footer>${o.id ? `<button type="button" class="btn danger" data-act="gDel">${I.trash}${gEdit.confirmDel ? 'مطمئنی؟ حذف کن' : 'حذف'}</button>` : ''}<span class="grow"></span><button type="button" class="btn ghost" data-act="gClose">انصراف</button><button type="submit" class="btn pri">ذخیره</button></footer></form>`;
}

function openGoal(id) {
  const g = id
    ? clone(S.D.goals.goals.find((x) => x.id === id))
    : { id: null, title: '', why: '', cat: (S.settings.cats[0] || {}).id, deadline: '', mode: 'ms', target: 10, current: 0, unit: '', ms: [], done: false, notes: '' };
  gEdit = { type: 'goal', o: g, confirmDel: false };
  drawG();
  $('#gDlg').showModal();
  setTimeout(() => $('#g-title') && $('#g-title').focus(), 30);
}

function openClass(id) {
  const c = id
    ? clone(S.D.term.classes.find((x) => x.id === id))
    : { id: null, title: '', day: S.settings.weekStart, start: '08:00', end: '10:00', room: '', teacher: '', color: '#2F6FDB', cat: 'study' };
  gEdit = { type: 'class', o: c, confirmDel: false };
  drawG();
  $('#gDlg').showModal();
  setTimeout(() => $('#c-title') && $('#c-title').focus(), 30);
}

const BULK_DAYS = [
  ['یکشنبه', 0], ['یک‌شنبه', 0], ['یک', 0], ['ی', 0],
  ['دوشنبه', 1], ['د', 1],
  ['سه‌شنبه', 2], ['سهشنبه', 2], ['سه شنبه', 2], ['س', 2],
  ['چهارشنبه', 3], ['چهار', 3], ['چ', 3],
  ['پنج‌شنبه', 4], ['پنجشنبه', 4], ['پنج', 4], ['پ', 4],
  ['جمعه', 5], ['ج', 5],
  ['شنبه', 6], ['ش', 6]
];
const BULK_PALETTE = ['#2F6FDB', '#0E7C72', '#D9822B', '#B8285E', '#7C4DFF', '#2E9E6B', '#C0392B', '#3B4A57'];

function parseBulkClasses(raw) {
  const lines = String(raw || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out = [];
  const colorByTitle = new Map();
  let cIdx = (S.D.term.classes || []).length;

  for (const line of lines) {
    if (line.startsWith('#') || /^عنوان[|,،]/.test(line)) continue;
    const delim = line.includes('|') ? '|' : ',';
    const parts = line.split(delim).map((p) => p.trim());
    if (parts.length < 3) continue;
    const title = parts[0];
    if (!title) continue;

    // Parse days (comma / Persian comma / slash / space separated)
    const dayTokens = parts[1].split(/[،,/و\s]+/).map((x) => x.trim()).filter(Boolean);
    const days = [];
    for (const tok of dayTokens) {
      const m = BULK_DAYS.find(([k]) => tok === k || tok.startsWith(k));
      if (m && !days.includes(m[1])) days.push(m[1]);
    }
    if (!days.length) continue;

    // Parse time range: 08:00-10:00 or 8:00 تا 10:00
    const tStr = en(parts[2]);
    const tm = tStr.match(/(\d{1,2})(?::(\d{2}))?\s*(?:-|–|تا|to)\s*(\d{1,2})(?::(\d{2}))?/i);
    if (!tm) continue;
    const start = `${pad(Math.min(23, +tm[1]))}:${pad(Math.min(59, +(tm[2] || 0)))}`;
    const end = `${pad(Math.min(23, +tm[3]))}:${pad(Math.min(59, +(tm[4] || 0)))}`;

    const room = parts[3] || '';
    const teacher = parts[4] || '';
    if (!colorByTitle.has(title)) {
      colorByTitle.set(title, BULK_PALETTE[cIdx++ % BULK_PALETTE.length]);
    }
    const color = colorByTitle.get(title);
    for (const day of days) {
      out.push({ id: rid(), title, day, start, end, room, teacher, color, cat: 'study' });
    }
  }
  return out;
}

function openBulkClass() {
  const dlg = $('#gDlg');
  if (!dlg) return;
  dlg.innerHTML = `<form id="bulkClassForm" class="dlg-body" novalidate>
    <div class="dlg-h">
      <h3>ورود دسته‌جمعی برنامه کلاسی</h3>
      <button type="button" class="iconbtn" data-act="gClose" aria-label="بستن">${I.x}</button>
    </div>
    <p class="muted" style="margin:0;font-size:13px">هر خط یک درس بنویس با فرمت: <code>نام درس | روزها | ساعت شروع-پایان | مکان (اختیاری) | استاد (اختیاری)</code> — از ویرگول CSV هم پشتیبانی می‌شود.</p>
    <textarea id="bulkClassTxt" rows="7" placeholder="ریاضی مهندسی | شنبه،دوشنبه | 08:00-10:00 | کلاس ۲۰۴ | دکتر رضایی&#10;ساختمان داده | یکشنبه،سه‌شنبه | 10:30-12:00 | سایت ۲&#10;آزمایشگاه فیزیک | چهارشنبه | 14:00-16:00 | آزمایشگاه ۱" required></textarea>
    <label class="chkline"><input type="checkbox" id="bulkAddStudy" checked> درس‌های مطالعه هم هم‌زمان از این لیست ساخته شوند</label>
    <div class="dlg-f">
      <button type="submit" class="btn pri">افزودن همه کلاس‌ها</button>
      <button type="button" class="btn ghost" data-act="gClose">انصراف</button>
    </div>
  </form>`;
  if (!dlg.open) dlg.showModal();
  setTimeout(() => $('#bulkClassTxt')?.focus(), 30);
}


function readG() {
  const o = gEdit.o;
  if (gEdit.type === 'goal') {
    o.title = $('#g-title').value.trim();
    o.why = $('#g-why').value.trim();
    o.cat = $('#g-cat').value;
    o.deadline = $('#g-dl').value;
    o.notes = $('#g-notes').value;
    if (o.mode === 'ms' && $('#g-ms')) {
      const lines = $('#g-ms')
        .value.split('\n')
        .map((x) => x.trim())
        .filter(Boolean);
      o.ms = lines.map((t) => o.ms.find((m) => m.t === t) || { id: rid(), t, d: false });
    }
    if (o.mode === 'num' && $('#g-cur')) {
      o.current = +$('#g-cur').value || 0;
      o.target = Math.max(1, +$('#g-tgt').value || 1);
      o.unit = $('#g-unit').value.trim();
    }
  } else {
    o.title = $('#c-title').value.trim();
    o.day = +$('#c-day').value;
    o.start = $('#c-start').value;
    o.end = $('#c-end').value;
    o.room = $('#c-room').value.trim();
    o.teacher = $('#c-teacher').value.trim();
    o.cat = $('#c-cat').value;
    o.color = safeColor($('#c-color').value);
  }
}

function saveG(toast, render) {
  readG();
  const o = gEdit.o;
  if (!o.title) return;
  if (gEdit.type === 'goal') {
    const L = S.D.goals.goals;
    if (o.id) {
      const i = L.findIndex((x) => x.id === o.id);
      delete o.sample;
      L[i] = o;
    } else {
      o.id = rid();
      o.created = Date.now();
      L.push(o);
    }
    markDirty('goals');
  } else {
    if (o.end && o.start && o.end <= o.start) {
      toast('ساعت پایان باید بعد از شروع باشد');
      return;
    }
    const L = S.D.term.classes;
    if (o.id) {
      const i = L.findIndex((x) => x.id === o.id);
      delete o.sample;
      L[i] = o;
    } else {
      o.id = rid();
      L.push(o);
    }
    markDirty('term');
  }
  $('#gDlg').close();
  render();
}

export function planClick(act, a, { addTask, render, toast }) {
  const st = S.D.study;
  switch (act) {
    case 'ptab':
      S.ptab = a.dataset.v;
      render();
      return true;
    case 'jset': {
      const d = a.dataset.d;
      const k = a.dataset.j;
      const v = +a.dataset.v;
      const cur = k.split('.').reduce((o, p) => o && o[p], J(d));
      setJ(d, k, cur === v ? 0 : v);
      render();
      return true;
    }
    case 'water': {
      const d = a.dataset.d;
      const v = +a.dataset.v;
      setJ(d, 'water', J(d).water === v ? v - 1 : v);
      render();
      return true;
    }
    case 't3ToTasks': {
      const d = a.dataset.date;
      const j = J(d);
      const ex = itemsOn(d).map((x) => x.title);
      let n = 0;
      j.top3.forEach((x) => {
        if (x.t.trim() && !ex.includes(x.t.trim())) {
          addTask(d, { title: x.t.trim(), prio: 2 });
          n++;
        }
      });
      toast(n ? fa(n) + ' کار مهم به فهرست اضافه شد' : 'چیز تازه‌ای برای افزودن نبود');
      render();
      return true;
    }
    case 'editSubj':
      editSubj = editSubj === a.dataset.s ? null : a.dataset.s;
      render();
      return true;
    case 'delSubj':
      if (a.dataset.c !== '1') {
        a.dataset.c = '1';
        a.innerHTML = I.trash + 'مطمئنی؟ دوباره بزن';
        return true;
      }
      st.subjects = st.subjects.filter((s) => s.id !== a.dataset.s);
      editSubj = null;
      markDirty('study');
      render();
      return true;
    case 'topicRead': {
      const tp = subjOf(a.dataset.s).topics.find((x) => x.id === a.dataset.t);
      if (tp) {
        tp.studied = today();
        tp.revs = [];
        markDirty('study');
        toast('مرور اول برای فردا زمان‌بندی شد');
      }
      render();
      return true;
    }
    case 'topicDel': {
      const s = subjOf(a.dataset.s);
      s.topics = s.topics.filter((x) => x.id !== a.dataset.t);
      markDirty('study');
      render();
      return true;
    }
    case 'revDone': {
      const tp = subjOf(a.dataset.s).topics.find((x) => x.id === a.dataset.t);
      if (tp) {
        const q = a.dataset.q || 'good';
        const res = sm2Preview(tp, q);
        tp.ease = res.ease;
        tp.interval = res.interval;
        tp.revs.push(today());
        tp.nextRev = addD(today(), res.interval);
        tp.snooze = '';
        markDirty('study');
        toast(`مرور بعدی (${fa(res.interval)} روز دیگر): ${jlabel(tp.nextRev)}`);
      }
      render();
      return true;
    }
    case 'revSkip': {
      const tp = subjOf(a.dataset.s).topics.find((x) => x.id === a.dataset.t);
      if (tp) {
        tp.snooze = addD(today(), 1);
        markDirty('study');
      }
      render();
      return true;
    }
    case 'delSess': {
      const d = a.dataset.date;
      const b = B(d);
      b.st[d] = (b.st[d] || []).filter((x) => x.id !== a.dataset.sid);
      markDirty(bkey(d));
      render();
      return true;
    }
    case 'studyFromTerm': {
      const names = [...new Set(S.D.term.classes.filter((c) => !c.sample).map((c) => c.title))];
      names.forEach((n) => {
        if (!st.subjects.some((s) => s.name === n)) {
          const c = S.D.term.classes.find((x) => x.title === n);
          st.subjects.push({ id: rid(), name: n, color: safeColor(c.color), target: 4, topics: [] });
        }
      });
      markDirty('study');
      render();
      return true;
    }
    case 'gfilter':
      gFilter = a.dataset.v;
      render();
      return true;
    case 'goalNew':
      openGoal();
      return true;
    case 'goalEdit':
      openGoal(a.dataset.g);
      return true;
    case 'gms': {
      const g = S.D.goals.goals.find((x) => x.id === a.dataset.g);
      const m = g && g.ms.find((x) => x.id === a.dataset.m);
      if (m) {
        m.d = !m.d;
        markDirty('goals');
        if (g.ms.every((x) => x.d)) toast('همه‌ی گام‌ها انجام شد؛ اگر به نتیجه رسیدی، علامتش بزن.');
      }
      render();
      return true;
    }
    case 'gnum': {
      const g = S.D.goals.goals.find((x) => x.id === a.dataset.g);
      if (g) {
        g.current = Math.max(0, (+g.current || 0) + +a.dataset.n);
        markDirty('goals');
      }
      render();
      return true;
    }
    case 'gToday': {
      const g = S.D.goals.goals.find((x) => x.id === a.dataset.g);
      const m = g && g.ms.find((x) => !x.d);
      if (m) {
        addTask(today(), { title: m.t + ' (' + g.title + ')', cat: g.cat, prio: 2 });
        toast('به کارهای امروز اضافه شد');
      }
      render();
      return true;
    }
    case 'gDone': {
      const g = S.D.goals.goals.find((x) => x.id === a.dataset.g);
      if (g) {
        g.done = !g.done;
        g.doneAt = g.done ? today() : '';
        markDirty('goals');
        if (g.done) toast('آفرین! یک هدف دیگر به نتیجه رسید.');
      }
      render();
      return true;
    }
    case 'gmode':
      readG();
      gEdit.o.mode = a.dataset.v;
      drawG();
      return true;
    case 'gClose':
      $('#gDlg').close();
      return true;
    case 'gDel':
      if (!gEdit.confirmDel) {
        readG();
        gEdit.confirmDel = true;
        drawG();
        return true;
      }
      if (gEdit.type === 'goal') {
        S.D.goals.goals = S.D.goals.goals.filter((x) => x.id !== gEdit.o.id);
        markDirty('goals');
      } else {
        S.D.term.classes = S.D.term.classes.filter((x) => x.id !== gEdit.o.id);
        markDirty('term');
      }
      $('#gDlg').close();
      render();
      return true;
    case 'classNew':
      openClass();
      return true;
    case 'classBulkOpen':
      openBulkClass();
      return true;
    case 'termNew': {
      const newName = prompt('نام ترم جدید را بنویس (مثلاً: بهار ۱۴۰۵):');
      if (!newName || !newName.trim()) return true;
      const tm = S.D.term;
      tm.archives = Array.isArray(tm.archives) ? tm.archives : [];
      if (tm.name || (tm.classes && tm.classes.length) || (tm.deadlines && tm.deadlines.length)) {
        tm.archives.unshift({
          id: 'term-' + rid(),
          name: tm.name || 'ترم قبلی',
          start: tm.start || '',
          end: tm.end || '',
          classes: clone(tm.classes || []),
          deadlines: clone(tm.deadlines || []),
          archivedAt: Date.now()
        });
      }
      tm.name = newName.trim();
      tm.start = today();
      tm.end = addD(today(), 120);
      tm.classes = [];
      tm.deadlines = [];
      markDirty('term');
      render();
      toast(`ترم «${tm.name}» ساخته شد و ترم قبلی در آرشیو ذخیره شد`);
      return true;
    }
    case 'termDelArch': {
      const archs = S.D.term.archives || [];
      if (!archs.length) return true;
      const list = archs.map((a, i) => `${fa(i + 1)}. ${a.name || 'بدون نام'}`).join('\n');
      const ans = prompt(`شماره ترم آرشیوشده برای حذف دائمی را بنویس (یا لغو کن):\n${list}`);
      const idx = ans ? +en(ans).trim() - 1 : -1;
      if (idx >= 0 && idx < archs.length) {
        const [rem] = archs.splice(idx, 1);
        markDirty('term');
        render();
        toast(`ترم «${rem.name}» از آرشیو حذف شد`);
      }
      return true;
    }
    case 'classEdit':
      openClass(a.dataset.id);
      return true;
    case 'dlDone': {
      const x = S.D.term.deadlines.find((y) => y.id === a.dataset.id);
      if (x) {
        x.done = !x.done;
        markDirty('term');
      }
      render();
      return true;
    }
    case 'dlDel':
      if (a.dataset.c !== '1') {
        a.dataset.c = '1';
        a.innerHTML = I.trash;
        a.title = 'برای حذف دوباره بزن';
        a.style.color = 'var(--danger)';
        return true;
      }
      S.D.term.deadlines = S.D.term.deadlines.filter((y) => y.id !== a.dataset.id);
      markDirty('term');
      render();
      return true;
    case 'dlPush': {
      const x = S.D.term.deadlines.find((y) => y.id === a.dataset.id);
      if (!x) return true;
      openPush();
      pushF.text = x.type + ': ' + x.title + ' — ' + WD[dow(x.date)] + ' ' + jlabel(x.date) + (x.time ? ' ساعت ' + fa(x.time) : '');
      const pd = addD(x.date, -1);
      if (pd >= today()) {
        pushF.date = pd;
        pushF.time = '20:00';
      }
      drawPush();
      return true;
    }
    case 'clearDocSample':
      clearDocSamples();
      toast('نمونه‌های پلنر حذف شدند');
      render();
      return true;
  }
  return false;
}

export function planSubmit(f, { render, toast }) {
  if (f.id === 'bulkClassForm') {
    const raw = $('#bulkClassTxt')?.value || '';
    const parsed = parseBulkClasses(raw);
    if (!parsed.length) {
      toast('هیچ خط معتبری پیدا نشد. فرمت: نام درس | شنبه،دوشنبه | 08:00-10:00');
      return true;
    }
    parsed.forEach((c) => S.D.term.classes.push(c));
    markDirty('term');
    let addedSubj = 0;
    if ($('#bulkAddStudy')?.checked) {
      const titles = [...new Set(parsed.map((c) => c.title))];
      titles.forEach((title) => {
        if (!S.D.study.subjects.some((s) => s.name === title)) {
          const sampleC = parsed.find((c) => c.title === title);
          S.D.study.subjects.push({ id: rid(), name: title, color: sampleC.color, topics: [] });
          addedSubj++;
        }
      });
      if (addedSubj) markDirty('study');
    }
    const dlg = $('#gDlg');
    if (dlg && dlg.open) dlg.close();
    render();
    toast(addedSubj ? `${fa(parsed.length)} کلاس و ${fa(addedSubj)} درس جدید اضافه شد` : `${fa(parsed.length)} کلاس جدید اضافه شد`);
    return true;
  }
  if (f.id === 'sessForm') {
    const sj = $('#s-subj').value;
    const topic = $('#s-topic').value.trim();
    const d = $('#s-date').value || today();
    const min = +$('#s-min').value || 0;
    if (!min) {
      toast('مدت مطالعه را بنویس');
      return true;
    }
    const n = +$('#s-n').value || 0;
    const c = +$('#s-c').value || 0;
    const w = +$('#s-w').value || 0;
    if (c + w > n && n) {
      toast('جمع درست و غلط از تعداد تست بیشتر است');
      return true;
    }
    ensure([d]).then(() => {
      const b = B(d);
      (b.st[d] || (b.st[d] = [])).push({ id: rid(), subj: sj, topic, min, n: n || c + w, c, w, note: $('#s-note').value.trim() });
      markDirty(bkey(d));
      const s = subjOf(sj);
      let tp = s.topics.find((x) => x.t === topic);
      if (topic && !tp && s.id) {
        tp = { id: rid(), t: topic, studied: '', revs: [], snooze: '' };
        s.topics.push(tp);
      }
      if (tp && !tp.studied) {
        tp.studied = d;
        tp.revs = [];
      }
      if (s.id) markDirty('study');
      toast('جلسه ثبت شد');
      render();
    });
    return true;
  }
  if (f.id === 'subjForm') {
    const v = $('#subj-new').value.trim();
    if (!v) return true;
    const pal = ['#2F6FDB', '#C2417A', '#2E9E6B', '#D9822B', '#7A5AC8', '#1F8A9E', '#9E5B1F'];
    S.D.study.subjects.push({ id: rid(), name: v, color: pal[S.D.study.subjects.length % pal.length], target: 4, topics: [] });
    markDirty('study');
    render();
    $('#subj-new') && $('#subj-new').focus();
    return true;
  }
  if (f.id === 'dlForm') {
    const t = $('#dl-title').value.trim();
    const d = $('#dl-date').value;
    if (!t || !d) return true;
    S.D.term.deadlines.push({
      id: rid(),
      title: t,
      type: $('#dl-type').value,
      date: d,
      time: $('#dl-time').value,
      course: $('#dl-course').value.trim(),
      done: false
    });
    markDirty('term');
    render();
    toast('ثبت شد');
    return true;
  }
  if (f.id === 'gForm') {
    saveG(toast, render);
    return true;
  }
  return false;
}

export function planInput(t) {
  if (t.dataset.j && t.dataset.d && t.type !== 'checkbox') {
    setJ(t.dataset.d, t.dataset.j, t.value);
    return true;
  }
  if (t.dataset.tf && t.type !== 'checkbox' && t.type !== 'date') {
    S.D.term[t.dataset.tf] = t.value;
    markDirty('term');
    return true;
  }
  if (t.dataset.sf && t.type === 'text') {
    subjOf(t.dataset.s).name = t.value;
    markDirty('study');
    return true;
  }
  if (t.id === 's-wg') {
    S.D.study.weekGoal = Math.max(0, +t.value || 0);
    markDirty('study');
    return true;
  }
  return false;
}

export function planChange(t, render) {
  if (t.id === 'termSwitch' && t.value && t.value !== '__active') {
    const tm = S.D.term;
    tm.archives = Array.isArray(tm.archives) ? tm.archives : [];
    const idx = tm.archives.findIndex((a) => a.id === t.value);
    if (idx >= 0) {
      const [picked] = tm.archives.splice(idx, 1);
      // Archive current active term before switching
      tm.archives.unshift({
        id: 'term-' + rid(),
        name: tm.name || 'ترم قبلی',
        start: tm.start || '',
        end: tm.end || '',
        classes: clone(tm.classes || []),
        deadlines: clone(tm.deadlines || []),
        archivedAt: Date.now()
      });
      tm.name = picked.name || '';
      tm.start = picked.start || '';
      tm.end = picked.end || '';
      tm.classes = clone(picked.classes || []);
      tm.deadlines = clone(picked.deadlines || []);
      markDirty('term');
      render();
    }
    return true;
  }
  if (t.dataset.j && t.dataset.d && t.type === 'checkbox') {
    setJ(t.dataset.d, t.dataset.j, t.checked);
    render();
    return true;
  }
  if (t.dataset.tf) {
    S.D.term[t.dataset.tf] = t.type === 'checkbox' ? t.checked : t.value;
    markDirty('term');
    render();
    return true;
  }
  if (t.dataset.sf && t.type !== 'text') {
    const s = subjOf(t.dataset.s);
    s[t.dataset.sf] = t.type === 'number' ? Math.max(0, +t.value || 0) : safeColor(t.value);
    markDirty('study');
    render();
    return true;
  }
  if (t.id === 's-wg') {
    render();
    return true;
  }
  return false;
}

export function planKey(e, render) {
  const t = e.target;
  if (t.classList && t.classList.contains('addtopic') && e.key === 'Enter') {
    e.preventDefault();
    const v = t.value.trim();
    if (!v) return true;
    subjOf(t.dataset.s).topics.push({ id: rid(), t: v, studied: '', revs: [], snooze: '' });
    markDirty('study');
    render();
    const n = document.getElementById('at-' + t.dataset.s);
    n && n.focus();
    return true;
  }
  return false;
}
