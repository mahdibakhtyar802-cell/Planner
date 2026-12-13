import { addD, dow, esc, fa, fmtMin, jal, jlabel, today, WD, weekDates } from '../core/date.js';
import { B, catOf, itemsOn, plannedMin, S } from '../core/state.js';
import { I } from '../ui/icons.js';
import { habitStreak } from './day.js';

function weekStats(ds) {
  let tot = 0;
  let dn = 0;
  let foc = 0;
  let hd = 0;
  let hp = 0;
  const byCat = {};
  const perDay = [];
  ds.forEach((d) => {
    const it = itemsOn(d);
    const x = it.filter((i) => i.done).length;
    tot += it.length;
    dn += x;
    perDay.push({ d, t: it.length, x });
    const f = B(d).focus[d] || {};
    for (const k in f) {
      foc += f[k];
      byCat[k] = (byCat[k] || 0) + f[k];
    }
    S.settings.habits.forEach((h) => {
      if (h.days.includes(dow(d)) && d <= today()) {
        hp++;
        if ((B(d).habits[d] || []).includes(h.id)) hd++;
      }
    });
  });
  return { tot, dn, foc, hd, hp, byCat, perDay };
}

function delta(a, b, suf = '') {
  if (b === 0 && a === 0) return '';
  const df = a - b;
  if (!df) return '<span class="delta">بدون تغییر</span>';
  return `<span class="delta ${df > 0 ? 'up' : 'down'} num">${df > 0 ? '+' : '−'}${fa(Math.abs(Math.round(df)))}${suf} نسبت به هفته‌ی قبل</span>`;
}

/** 12-week Jalali study & focus heatmap */
function jalaliHeatmapCard() {
  const t0 = today();
  const cols = [];
  // Build 12 weeks ending at current week
  const curW = weekDates(t0, S.settings.weekStart);
  const startOf12 = addD(curW[0], -11 * 7);
  for (let w = 0; w < 12; w++) {
    const cells = [];
    for (let i = 0; i < 7; i++) {
      const d = addD(startOf12, w * 7 + i);
      const b = B(d);
      const focMin = Object.values(b.focus[d] || {}).reduce((a, x) => a + x, 0);
      const stMin = (b.st[d] || []).reduce((a, x) => a + (+x.min || 0), 0);
      const total = focMin + stMin;
      const lvl = total >= 180 ? 'l4' : total >= 90 ? 'l3' : total >= 45 ? 'l2' : total > 0 ? 'l1' : '';
      cells.push(
        `<button type="button" class="hm-cell ${lvl}" data-act="goday" data-date="${d}" title="${WD[dow(d)]} ${jlabel(d)}: ${fmtMin(total)}" aria-label="${jlabel(d)}: ${fmtMin(total)}"></button>`
      );
    }
    cols.push(`<div class="hm-col">${cells.join('')}</div>`);
  }
  return `<section class="card" style="margin-top:16px">
    <h3>نقشه حرارتی تمرکز و مطالعه (۱۲ هفته اخیر)<span class="sp">روی هر روز بزن تا باز شود</span></h3>
    <div class="heatmap">${cols.join('')}</div>
  </section>`;
}

/** Eisenhower Priority Matrix for active tasks in the next 7 days */
function eisenhowerCard() {
  const t0 = today();
  const q1 = [];
  const q2 = [];
  const q3 = [];
  const q4 = [];
  for (let i = -3; i <= 7; i++) {
    const d = addD(t0, i);
    const urgent = i <= 1; // overdue, today, or tomorrow
    for (const x of itemsOn(d)) {
      if (x.done || x.kind !== 't') continue;
      const important = x.prio === 2;
      if (important && urgent) q1.push(x);
      else if (important && !urgent) q2.push(x);
      else if (!important && urgent && x.prio >= 1) q3.push(x);
      else q4.push(x);
    }
  }
  const renderQ = (list) =>
    list.length
      ? list
          .slice(0, 5)
          .map(
            (x) =>
              `<button type="button" class="btn sm ghost" style="justify-content:space-between;width:100%" data-act="goday" data-date="${x.date}" data-open="${x.id}"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(
                x.title
              )}</span><small class="muted num">${jlabel(x.date)}</small></button>`
          )
          .join('')
      : '<span class="muted" style="font-size:.85em">موردی نیست</span>';

  return `<section class="card" style="margin-top:16px">
    <h3>ماتریس اولویت آیزنهاور<span class="sp">کارهای باز (۳ روز قبل تا ۷ روز آینده)</span></h3>
    <div class="ematrix">
      <div class="eq q1"><h4>فوری و مهم <span class="tag hi num">${fa(q1.length)}</span></h4>${renderQ(q1)}</div>
      <div class="eq q2"><h4>مهم (برنامه‌ریزی کن) <span class="tag num">${fa(q2.length)}</span></h4>${renderQ(q2)}</div>
      <div class="eq q3"><h4>فوری با اهمیت متوسط <span class="tag warn num">${fa(q3.length)}</span></h4>${renderQ(q3)}</div>
      <div class="eq q4"><h4>کم‌اهمیت / قابل تعویق <span class="tag num">${fa(q4.length)}</span></h4>${renderQ(q4)}</div>
    </div>
  </section>`;
}


function plannedVsActualCard() {
  const byCat = {};
  let totP = 0;
  let totA = 0;
  let cnt = 0;
  Object.values(S.B).forEach((b) => {
    (b.tasks || []).forEach((t) => {
      const pm = plannedMin(t);
      if (pm > 0 && t.spent > 0) {
        totP += pm;
        totA += t.spent;
        cnt++;
        const k = t.cat || 'none';
        if (!byCat[k]) byCat[k] = { p: 0, a: 0 };
        byCat[k].p += pm;
        byCat[k].a += t.spent;
      }
    });
  });
  if (!cnt) {
    return `<section class="card"><h3>دقت تخمین زمان (برنامه در برابر واقعیت)</h3><div class="muted">وقتی روی کارهای زمان‌دار پومودورو اجرا کنی، مقایسه زمان برنامه‌ریزی‌شده با زمان واقعی اینجا نمایش داده می‌شود.</div></section>`;
  }
  const ratio = Math.round((totA / totP) * 100);
  const verdict =
    ratio > 115
      ? `معمولاً کارها ${fa(ratio - 100)}٪ بیشتر از تخمینت طول می‌کشند؛ وقت بیشتری در نظر بگیر.`
      : ratio < 85
        ? `معمولاً سریع‌تر از تخمینت تمام می‌کنی (${fa(ratio)}٪ زمان برنامه‌ریزی‌شده).`
        : 'تخمین زمان تو بسیار دقیق و واقع‌بینانه است!';
  const rows = Object.entries(byCat)
    .map(([cid, v]) => {
      const c = catOf(cid);
      const pct = Math.min(100, Math.round((v.a / Math.max(v.p, v.a)) * 100));
      return `<div class="pva-row">
        <div class="pva-top"><span><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</span><span class="num muted">برنامه ${fmtMin(v.p)} / واقعی ${fmtMin(v.a)}</span></div>
        <div class="bar"><i style="width:${pct}%;background:${v.a > v.p * 1.15 ? 'var(--hi)' : c.color}"></i></div>
      </div>`;
    })
    .join('');
  return `<section class="card">
    <h3>دقت تخمین زمان<span class="sp num">${fa(cnt)} کار بررسی‌شده</span></h3>
    <p class="muted" style="margin:0 0 10px">${verdict}</p>
    ${rows}
  </section>`;
}

export function vStats() {
  const ds = weekDates(S.cur, S.settings.weekStart);
  const pv = weekDates(addD(S.cur, -7), S.settings.weekStart);
  const a = weekStats(ds);
  const b = weekStats(pv);
  const pct = (x) => (x.tot ? Math.round((x.dn / x.tot) * 100) : 0);
  const hpct = (x) => (x.hp ? Math.round((x.hd / x.hp) * 100) : 0);

  const W = 700;
  const H = 230;
  const pl = 34;
  const pb = 34;
  const pt = 14;
  const cw = (W - pl - 10) / 7;
  const mx = Math.max(4, ...a.perDay.map((p) => p.t));
  const yt = Math.ceil(mx / 4);
  const ym = yt * 4;
  const y = (v) => pt + (H - pt - pb) * (1 - v / ym);

  let grid = '';
  for (let i = 0; i <= 4; i++) {
    const v = i * yt;
    grid += `<line x1="${pl}" x2="${W - 6}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-dasharray="${i ? '3 4' : ''}"/><text x="${pl - 8}" y="${
      y(v) + 4
    }" text-anchor="end" font-size="11" fill="var(--muted)">${fa(v)}</text>`;
  }

  const bars = a.perDay
    .map((p, i) => {
      const x = pl + i * cw + cw * 0.2;
      const w = cw * 0.6;
      return `<rect x="${x}" y="${y(p.t)}" width="${w}" height="${y(0) - y(p.t)}" rx="5" fill="var(--surface-2)"/><rect x="${x}" y="${y(p.x)}" width="${w}" height="${
        y(0) - y(p.x)
      }" rx="5" fill="var(--accent)"/>${
        p.t ? `<text x="${x + w / 2}" y="${y(p.t) - 5}" text-anchor="middle" font-size="11" fill="var(--muted)">${fa(p.x)}/${fa(p.t)}</text>` : ''
      }<text x="${x + w / 2}" y="${H - 12}" text-anchor="middle" font-size="12" fill="var(--ink)" font-weight="${p.d === today() ? 800 : 400}">${
        WD[dow(p.d)]
      }</text>`;
    })
    .join('');

  const cats = Object.entries(a.byCat).sort((x, y) => y[1] - x[1]);
  const cmax = Math.max(1, ...cats.map((c) => c[1]));
  const ja = jal(ds[0]);

  return `<div class="weekhead">
      <h2>آمار هفته</h2><span class="muted">${jlabel(ds[0])} تا ${jlabel(ds[6])} ${fa(ja.y)}</span>
      <div class="dnav" style="margin-inline-start:auto">
        <button class="iconbtn" data-act="shift" data-n="-7" aria-label="هفته قبل">${I.prev}</button>
        <button class="btn sm" data-act="today">این هفته</button>
        <button class="iconbtn" data-act="shift" data-n="7" aria-label="هفته بعد">${I.next}</button>
      </div>
    </div>
    <div class="sgrid">
      <div class="card kpi"><small>کارهای انجام‌شده</small><b class="num">${fa(a.dn)}<span class="muted" style="font-size:.5em"> از ${fa(a.tot)}</span></b>${delta(a.dn, b.dn)}</div>
      <div class="card kpi"><small>درصد انجام</small><b class="num">${fa(pct(a))}٪</b>${delta(pct(a), pct(b), '٪')}</div>
      <div class="card kpi"><small>زمان تمرکز</small><b class="num">${fa((a.foc / 60).toFixed(1))}<span class="muted" style="font-size:.5em"> ساعت</span></b>${delta(a.foc, b.foc, ' دقیقه')}</div>
      <div class="card kpi"><small>پایبندی به عادت‌ها</small><b class="num">${fa(hpct(a))}٪</b>${delta(hpct(a), hpct(b), '٪')}</div>
    </div>
    <div class="s2">
      <section class="card">
        <h3>انجام کارها در روزهای هفته<span class="sp"><i class="dot" style="background:var(--accent)"></i> انجام‌شده &nbsp;<i class="dot" style="background:var(--surface-2);border:1px solid var(--line)"></i> کل</span></h3>
        <div style="overflow-x:auto"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="نمودار کارهای انجام‌شده در هر روز" style="min-width:460px">${grid}${bars}</svg></div>
      </section>
      <div style="display:flex;flex-direction:column;gap:16px;min-width:0">
        <section class="card">
          <h3>تمرکز بر اساس دسته</h3>
          ${
            cats.length
              ? cats
                  .map(([k, v]) => {
                    const c = catOf(k);
                    return `<div class="hbar"><span><i class="dot" style="background:${c.color}"></i> ${esc(c.name)}</span><div class="tr"><i style="width:${
                      (v / cmax) * 100
                    }%;background:${c.color}"></i></div><span class="num muted">${fmtMin(v)}</span></div>`;
                  })
                  .join('')
              : '<div class="muted">هنوز جلسه‌ی تمرکزی ثبت نشده. تایمر را از نمای روز شروع کن.</div>'
          }
        </section>
        <section class="card">
          <h3>عادت‌ها</h3>
          ${
            S.settings.habits.length
              ? `<table class="ht"><thead><tr><th>عادت</th><th>این هفته</th><th>رکورد پیاپی</th></tr></thead><tbody>${S.settings.habits
                  .map((h) => {
                    const p = ds.filter((d) => h.days.includes(dow(d)) && d <= today());
                    const x = p.filter((d) => (B(d).habits[d] || []).includes(h.id)).length;
                    return `<tr><td>${esc(h.name)}</td><td class="num">${fa(x)} از ${fa(p.length)}</td><td class="num">${fa(habitStreak(h, today()))} روز</td></tr>`;
                  })
                  .join('')}</tbody></table>`
              : '<div class="muted">عادتی تعریف نشده.</div>'
          }
        </section>
      </div>
    </div>
    ${jalaliHeatmapCard()}
    ${eisenhowerCard()}
    <div style="margin-top:14px">${plannedVsActualCard()}</div>
  `;
}
