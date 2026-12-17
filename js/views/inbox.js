import { addD, esc, fa, fmtMin, today } from '../core/date.js';
import { catOf, ENERGY, S, safeUrl } from '../core/state.js';
import { I } from '../ui/icons.js';

/**
 * TickTick / Things 3-inspired Inbox & Brain Dump view
 * Unscheduled ideas and tasks live here until triaged to Today, Tomorrow, or a specific date.
 */
export function vInbox() {
  const items = (S.D.inbox && S.D.inbox.items) || [];
  const t0 = today();
  const tm = addD(t0, 1);

  return `<section class="card">
    <h3>صندوق ورودی و پارکینگ ایده‌ها<span class="sp num">${fa(items.length)} مورد</span></h3>
    <p class="muted" style="margin:0 0 12px">کارهایی که هنوز زمان دقیقشان مشخص نیست اینجا خالی کن؛ بعداً با یک کلیک به امروز یا هفته منتقل می‌شوند.</p>
    <form class="qadd" id="inboxForm" autocomplete="off">
      <input id="inboxIn" placeholder="ایده یا کار بدون تاریخ… (مثلاً: خواندن مقاله جدید +۳۰د #درس #سبک https://...)" aria-label="افزودن به صندوق ورودی">
      <button class="btn pri" type="submit">${I.plus}ذخیره در صندوق</button>
    </form>
  </section>

  <section class="card" style="margin-top:14px">
    ${
      items.length
        ? `<div class="list" style="border:0">${items
            .map((it) => {
              const c = catOf(it.cat);
              const en = it.energy && ENERGY[it.energy] ? ENERGY[it.energy] : null;
              const u = safeUrl(it.url);
              return `<div class="task" style="--tc:${c.color}" draggable="true" data-inbox-id="${it.id}">
                <div class="tbody">
                  <div class="ttl">${esc(it.title)}</div>
                  <div class="meta">
                    <span class="chip"><i class="dot" style="background:${c.color}"></i>${esc(c.name)}</span>
                    ${it.est ? `<span class="chip num">${fmtMin(it.est)}</span>` : ''}
                    ${en ? `<span class="chip"><i class="dot" style="background:${en[1]}"></i>${en[0]}</span>` : ''}
                    ${it.prio === 2 ? '<span class="tag hi">مهم</span>' : ''}
                    ${u ? `<a class="chip linkchip" href="${esc(u)}" target="_blank" rel="noopener noreferrer">لینک ↗</a>` : ''}
                  </div>
                </div>
                <div class="tact" style="opacity:1">
                  <button class="btn sm" data-act="inboxTo" data-id="${it.id}" data-d="${t0}">امروز</button>
                  <button class="btn sm" data-act="inboxTo" data-id="${it.id}" data-d="${tm}">فردا</button>
                  <button class="iconbtn" data-act="inboxDel" data-id="${it.id}" aria-label="حذف">${I.trash}</button>
                </div>
              </div>`;
            })
            .join('')}</div>`
        : `<div class="empty empty-art"><svg class="empty-ico" viewBox="0 0 48 48" fill="none" aria-hidden="true"><rect x="8" y="12" width="32" height="24" rx="6" stroke="currentColor" stroke-width="1.8" opacity=".3"/><path d="M8 26h10l2.5 4h7L30 26h10" stroke="var(--accent)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg><b>صندوق ورودی خالی است!</b><p class="muted">ذهنت مرتب است؛ هر ایده‌ای آمد در کادر بالا ثبت کن.</p></div>`
    }
  </section>`;
}
