import { bkey, minToTime, rid, toMin } from '../core/date.js';
import { B, itemsOn, S } from '../core/state.js';
import { markDirty } from '../core/storage.js';

/**
 * Motion / Reclaim.ai-inspired Auto-Scheduler + Structured-inspired Day Templates
 */

const ENERGY_RANK = { high: 3, mid: 2, low: 1 };

export function autoScheduleDay(date) {
  const st = S.settings;
  const dayStart = (st.hours.from || 7) * 60;
  const dayEnd = (st.hours.to || 23) * 60;
  const all = itemsOn(date);

  // Build occupied intervals from existing timed tasks, classes, routines
  const busy = all
    .filter((x) => x.start && !x.done)
    .map((x) => {
      const s = Math.max(dayStart, toMin(x.start));
      let e = x.end ? toMin(x.end) : s + (x.est || 30);
      if (e <= s) e = s + 30;
      return { s, e: Math.min(dayEnd, e) };
    })
    .sort((a, b) => a.s - b.s);

  // Merge overlapping busy intervals
  const merged = [];
  for (const iv of busy) {
    if (!merged.length || iv.s > merged[merged.length - 1].e) merged.push({ ...iv });
    else merged[merged.length - 1].e = Math.max(merged[merged.length - 1].e, iv.e);
  }

  // Compute free gaps with a 10-minute breathing buffer
  const gaps = [];
  let cursor = dayStart;
  for (const iv of merged) {
    if (iv.s - cursor >= 15) gaps.push({ s: cursor, e: iv.s });
    cursor = Math.max(cursor, iv.e + 5);
  }
  if (dayEnd - cursor >= 15) gaps.push({ s: cursor, e: dayEnd });

  // Unscheduled undone tasks for this date
  const b = B(date);
  const candidates = b.tasks
    .filter((t) => t.date === date && !t.done && !t.start)
    .sort((a, z) => (z.prio || 0) - (a.prio || 0) || (ENERGY_RANK[z.energy] || 2) - (ENERGY_RANK[a.energy] || 2));

  const backup = candidates.map((t) => ({ id: t.id, start: t.start || '', end: t.end || '' }));
  let scheduledCount = 0;
  let overflowCount = 0;

  for (const t of candidates) {
    const dur = Math.max(15, t.est || 30);
    const gap = gaps.find((g) => g.e - g.s >= dur);
    if (gap) {
      t.start = minToTime(gap.s);
      t.end = minToTime(gap.s + dur);
      t.updatedAt = Date.now();
      gap.s += dur + 5; // 5 min transition buffer
      scheduledCount++;
    } else {
      overflowCount++;
    }
  }

  if (scheduledCount > 0) markDirty(bkey(date));
  return { scheduledCount, overflowCount, backup };
}

export function restoreAutoSchedule(date, backup) {
  const b = B(date);
  for (const snap of backup) {
    const t = b.tasks.find((x) => x.id === snap.id);
    if (t) {
      t.start = snap.start;
      t.end = snap.end;
      t.updatedAt = Date.now();
    }
  }
  markDirty(bkey(date));
}

export function applyTemplate(tplId, date) {
  const tpl = (S.settings.templates || []).find((x) => x.id === tplId);
  if (!tpl) return 0;
  const b = B(date);
  let added = 0;
  for (const blk of tpl.blocks || []) {
    const exists = b.tasks.some((t) => t.date === date && t.title === blk.title && t.start === blk.start);
    if (exists) continue;
    b.tasks.push({
      id: rid(),
      title: blk.title,
      date,
      start: blk.start || '',
      end: blk.end || '',
      cat: blk.cat || (S.settings.cats[0] && S.settings.cats[0].id) || 'study',
      prio: blk.prio ?? 1,
      est: blk.est || 0,
      energy: blk.energy || 'mid',
      done: false,
      subs: [],
      notes: '',
      created: Date.now(),
      updatedAt: Date.now()
    });
    added++;
  }
  if (added > 0) markDirty(bkey(date));
  return added;
}

export function saveDayAsTemplate(name, date) {
  const clean = (name || '').trim();
  if (!clean) return false;
  const tasks = B(date).tasks.filter((t) => t.date === date && t.start);
  if (!tasks.length) return false;
  S.settings.templates = S.settings.templates || [];
  S.settings.templates.push({
    id: 'tpl-' + rid(),
    name: clean,
    blocks: tasks.map((t) => ({
      title: t.title,
      start: t.start,
      end: t.end || '',
      cat: t.cat || 'study',
      prio: t.prio ?? 1,
      est: t.est || 0,
      energy: t.energy || 'mid'
    }))
  });
  S.settings.updatedAt = Date.now();
  markDirty('settings');
  return true;
}
