import { dow, esc, fa, jal, jlabel, monthCells, MONTHS, today, WD } from '../core/date.js';
import { catOf, itemsOn, S, sortItems } from '../core/state.js';
import { I } from '../ui/icons.js';

export function vMonth() {
  const { f, m, cells } = monthCells(S.cur, S.settings.weekStart);
  const j = jal(f);
  const t0 = today();
  const hd = [0, 1, 2, 3, 4, 5, 6].map((i) => WD[(S.settings.weekStart + i) % 7]);
  return `<div class="weekhead">
      <h2>${MONTHS[m - 1]} ${fa(j.y)}</h2>
      <div class="dnav" style="margin-inline-start:auto">
        <button class="iconbtn" data-act="month" data-n="-1" aria-label="ماه قبل" title="ماه قبل">${I.prev}</button>
        <button class="btn sm" data-act="today">این ماه</button>
        <button class="iconbtn" data-act="month" data-n="1" aria-label="ماه بعد" title="ماه بعد">${I.next}</button>
      </div>
    </div>
    <div class="mgrid">
      ${hd.map((h) => `<div class="mh">${h}</div>`).join('')}
      ${cells
        .map((d) => {
          const it = sortItems(itemsOn(d).filter((x) => (x.kind === 't' || x.kind === 'dl') && (S.filter === 'all' || x.cat === S.filter)));
          const jd = jal(d);
          return `<button class="mc${jd.m !== m ? ' out' : ''}${d === t0 ? ' today' : ''}" data-act="goday" data-date="${d}" aria-label="${
            WD[dow(d)]
          } ${jlabel(d)}: ${fa(it.length)} کار">
            <b class="num">${fa(jd.d)}</b>
            ${it
              .slice(0, 3)
              .map((x) => `<span class="mt${x.done ? ' d' : ''}"><i class="dot" style="background:${catOf(x.cat).color}"></i>${esc(x.title)}</span>`)
              .join('')}
            ${it.length > 3 ? `<span class="mt muted num">+${fa(it.length - 3)} کار دیگر</span>` : ''}
            <span class="mdots">${it
              .slice(0, 6)
              .map((x) => `<i class="dot" style="background:${catOf(x.cat).color};opacity:${x.done ? 0.4 : 1}"></i>`)
              .join('')}</span>
          </button>`;
        })
        .join('')}
    </div>`;
}
