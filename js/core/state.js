import { addD, bkey, clone, dow, rid, safeColor, today, toMin, wstart } from './date.js';

export const APP_VERSION = '3.6.0';
export const DOCS = ['study', 'goals', 'term', 'reminders', 'inbox'];
export const ENERGY = {
  low: ['سبک', '#2E9E6B'],
  mid: ['متوسط', '#D9822B'],
  high: ['سنگین', '#C0392B']
};
export const INT = [1, 3, 7, 14, 30];
export const DLTYPES = ['امتحان', 'میان‌ترم', 'کوئیز', 'تکلیف', 'ارائه', 'سایر'];
export const MOODS = [
  ['خیلی بد', '#C0392B'],
  ['بد', '#D9822B'],
  ['معمولی', '#B8A12E'],
  ['خوب', '#4F9D5B'],
  ['عالی', '#1E8A6E']
];

export const ACCENTS = {
  teal: ['#0E7C72', '#52D0BF', 'سبزآبی'],
  indigo: ['#3846A8', '#8F9CFF', 'نیلی'],
  rose: ['#B8285E', '#F28DB4', 'سرخابی'],
  amber: ['#9A5B00', '#F2B45A', 'کهربایی'],
  green: ['#2E7D3A', '#7FD08B', 'سبز'],
  slate: ['#3B4A57', '#A9BAC8', 'خاکستری']
};

export function defaults() {
  return {
    v: 1,
    title: 'برنامه‌ریز درس و کار',
    weekStart: 6,
    defaultView: 'day',
    theme: 'system',
    accent: 'teal',
    font: 'md',
    density: 'comfy',
    sort: 'time',
    hours: { from: 7, to: 23 },
    focusGoal: 240,
    waterGoal: 8,
    show: { pomo: true, timeline: true, habits: true, note: true, overdue: true },
    cats: [
      { id: 'study', name: 'درس', color: '#2F6FDB' },
      { id: 'work', name: 'کار', color: '#D9822B' },
      { id: 'personal', name: 'شخصی', color: '#2E9E6B' },
      { id: 'health', name: 'سلامتی', color: '#C2417A' }
    ],
    habits: [
      { id: 'h1', name: '۷ ساعت خواب', days: [0, 1, 2, 3, 4, 5, 6] },
      { id: 'h2', name: 'مرور فلش‌کارت‌ها', days: [0, 1, 2, 3, 6] },
      { id: 'h3', name: 'ورزش ۲۰ دقیقه', days: [0, 1, 2, 3, 4, 5, 6] },
      { id: 'h4', name: '۸ لیوان آب', days: [0, 1, 2, 3, 4, 5, 6] }
    ],
    routines: [
      { id: 'r1', title: 'مرور درس‌های امروز', cat: 'study', start: '21:00', end: '21:45', prio: 1, days: [0, 1, 2, 3, 6] }
    ],
    pomo: { work: 25, short: 5, long: 15, every: 4, auto: false, sound: true },
    remind: { on: true, before: 10, sound: true },
    energyBudget: 300,
    templates: [
      {
        id: 'tpl-uni',
        name: 'روز دانشگاه',
        blocks: [
          { title: 'مرور صبحگاهی درس‌ها', start: '08:00', end: '09:00', cat: 'study', energy: 'mid', est: 60 },
          { title: 'مطالعه عمیق و حل تمرین', start: '15:00', end: '17:00', cat: 'study', energy: 'high', est: 120 },
          { title: 'ورزش و استراحت', start: '18:00', end: '18:45', cat: 'health', energy: 'low', est: 45 },
          { title: 'مرور شبانه و آماده‌سازی فردا', start: '21:00', end: '21:30', cat: 'personal', energy: 'low', est: 30 }
        ]
      },
      {
        id: 'tpl-exam',
        name: 'روز فرجه امتحان',
        blocks: [
          { title: 'بلوک مطالعه عمیق ۱', start: '08:30', end: '10:30', cat: 'study', energy: 'high', est: 120 },
          { title: 'بلوک مطالعه عمیق ۲', start: '11:00', end: '13:00', cat: 'study', energy: 'high', est: 120 },
          { title: 'تست‌زنی و نمونه سؤال', start: '15:30', end: '17:30', cat: 'study', energy: 'high', est: 120 },
          { title: 'مرور سبک خلاصه‌ها', start: '20:00', end: '21:00', cat: 'study', energy: 'low', est: 60 }
        ]
      },
      {
        id: 'tpl-light',
        name: 'آخر هفته سبک',
        blocks: [
          { title: 'ورزش صبحگاهی', start: '09:30', end: '10:30', cat: 'health', energy: 'low', est: 60 },
          { title: 'پروژه یا مطالعه آزاد', start: '11:00', end: '12:30', cat: 'personal', energy: 'mid', est: 90 },
          { title: 'مرور هفتگی و برنامه‌ریزی هفته بعد', start: '18:00', end: '18:45', cat: 'personal', energy: 'low', est: 45 }
        ]
      }
    ]
  };
}

export const emptyB = () => ({ tasks: [], goals: {}, habits: {}, habitSkip: {}, habitNum: {}, routines: {}, notes: {}, focus: {}, jr: {}, st: {} });

export const emptyD = {
  study: () => ({ subjects: [], weekGoal: 30 }),
  goals: () => ({ goals: [], projects: [] }),
  term: () => ({ name: '', start: '', end: '', showInDay: true, classes: [], deadlines: [], archives: [] }),
  reminders: () => ({ items: {} }),
  inbox: () => ({ items: [] })
};

export function merge(base, o) {
  if (!o || typeof o !== 'object') return base;
  for (const k in o) {
    if (
      base[k] &&
      typeof base[k] === 'object' &&
      !Array.isArray(base[k]) &&
      o[k] &&
      typeof o[k] === 'object' &&
      !Array.isArray(o[k])
    ) {
      merge(base[k], o[k]);
    } else {
      base[k] = o[k];
    }
  }
  return base;
}

export const normB = (b) => merge(emptyB(), b || {});

export function normDoc(k, v) {
  const o = merge(emptyD[k](), v || {});
  if (k === 'study') {
    o.subjects.forEach((s) => {
      s.color = safeColor(s.color, '#2F6FDB');
      s.topics = (s.topics || []).map((x) => Object.assign({ id: rid(), t: '', studied: '', revs: [], snooze: '', ease: 2.5, interval: 0, nextRev: '' }, x));
    });
  }
  if (k === 'term') {
    o.classes.forEach((c) => {
      c.color = safeColor(c.color, '#2F6FDB');
    });
    o.archives = Array.isArray(o.archives) ? o.archives : [];
  }
  return o;
}

export function sanitizeSettings(st) {
  const out = merge(defaults(), st || {});
  out.cats = (out.cats || []).map((c) => ({ ...c, color: safeColor(c.color, '#2F6FDB') }));
  return out;
}

export const S = {
  settings: defaults(),
  B: {},
  D: {
    study: emptyD.study(),
    goals: emptyD.goals(),
    term: emptyD.term(),
    reminders: emptyD.reminders(),
    inbox: emptyD.inbox()
  },
  ptab: 'day',
  view: 'day',
  cur: today(),
  lastToday: today(),
  filter: 'all',
  hideDone: false,
  zen: false,
  cardOpen: { tl: true, hab: true, note: true },
  sample: false,
  q: '',
  searchOpen: false
};

export const B = (s) => S.B[bkey(s)] || (S.B[bkey(s)] = emptyB());
export const catOf = (id) => S.settings.cats.find((c) => c.id === id) || { id: 'none', name: 'بدون دسته', color: '#8A9692' };
export const subjOf = (id) => S.D.study.subjects.find((s) => s.id === id) || { id: '', name: 'بدون درس', color: '#8A9692', topics: [] };

/** Stable weekly goals key anchored to Saturday bucket, with fallback for legacy weekStart keys */
export function getWeekGoals(curDate) {
  const bk = bkey(curDate);
  const b = S.B[bk] || (S.B[bk] = emptyB());
  const stableKey = bk.slice(2); // YYYY-MM-DD (Saturday)
  const legacyKey = wstart(curDate, S.settings.weekStart);
  if (!b.goals[stableKey] && legacyKey !== stableKey && b.goals[legacyKey]?.length) {
    b.goals[stableKey] = b.goals[legacyKey];
  }
  return b.goals[stableKey] || (b.goals[stableKey] = []);
}

export const JR = () => ({
  focusWord: '',
  top3: [{ t: '', d: false }, { t: '', d: false }, { t: '', d: false }],
  plan: {},
  mood: 0,
  energy: 0,
  sleep: { bed: '', wake: '', q: 0 },
  water: 0,
  meals: { b: '', l: '', d: '', s: '' },
  ex: { min: '', type: '' },
  grat: ['', '', ''],
  win: '',
  learn: '',
  better: ''
});

export const J = (d) => merge(JR(), clone((B(d).jr || {})[d] || {}));

export function sampleData() {
  const t = today();
  const tm = addD(t, 1);
  const y = addD(t, -1);
  const mk = (date, o) =>
    Object.assign(
      { id: rid(), date, title: '', cat: 'study', prio: 1, start: '', end: '', est: 0, notes: '', subs: [], done: false, spent: 0, created: Date.now(), sample: true },
      o
    );
  const tasks = [
    mk(t, {
      title: 'خواندن فصل ۳ فیزیولوژی (قلب)',
      cat: 'study',
      prio: 2,
      start: '09:00',
      end: '11:00',
      est: 120,
      subs: [{ id: rid(), t: 'خلاصه‌نویسی', d: true }, { id: rid(), t: 'حل تست‌های آخر فصل', d: false }]
    }),
    mk(t, { title: 'جواب دادن به ایمیل‌ها', cat: 'work', prio: 0, est: 20 }),
    mk(t, { title: 'جلسه با تیم', cat: 'work', start: '16:00', end: '17:00' }),
    mk(t, { title: 'باشگاه', cat: 'health', start: '19:00', end: '20:00', done: true }),
    mk(tm, { title: 'تمرین آناتومی اندام فوقانی', cat: 'study', prio: 2, start: '10:00', end: '12:00' }),
    mk(tm, { title: 'خرید هفتگی', cat: 'personal' }),
    mk(addD(t, 2), { title: 'تحویل گزارش پروژه', cat: 'work', prio: 2 })
  ];
  const ys = mk(y, { title: 'مرتب کردن جزوه‌های هفته قبل', cat: 'study' });
  tasks.forEach((x) => B(x.date).tasks.push(x));
  B(y).tasks.push(ys);
  const gl = getWeekGoals(t);
  gl.push(
    { id: rid(), t: 'تموم کردن فصل ۳ و ۴ فیزیولوژی', d: false, sample: true },
    { id: rid(), t: '۱۰ ساعت تمرکز عمیق', d: false, sample: true }
  );
}

export function sampleDoc(k) {
  const t = today();
  const tp = (x, o) => Object.assign({ id: rid(), t: x, studied: '', revs: [], snooze: '' }, o || {});
  if (k === 'study') {
    return {
      weekGoal: 30,
      subjects: [
        { id: 's1', name: 'آناتومی', color: '#2F6FDB', target: 8, sample: true, topics: [tp('اندام فوقانی', { studied: addD(t, -4), revs: [addD(t, -3)] }), tp('اندام تحتانی', { studied: addD(t, -1) }), tp('قفسه‌ی سینه'), tp('سر و گردن')] },
        { id: 's2', name: 'فیزیولوژی', color: '#C2417A', target: 8, sample: true, topics: [tp('فیزیولوژی قلب', { studied: addD(t, -3), revs: [addD(t, -2)] }), tp('گردش خون', { studied: addD(t, -1) }), tp('کلیه'), tp('تنفس')] },
        { id: 's3', name: 'بیوشیمی', color: '#2E9E6B', target: 6, sample: true, topics: [tp('متابولیسم کربوهیدرات‌ها', { studied: addD(t, -7), revs: [addD(t, -6), addD(t, -3)] }), tp('آنزیم‌ها'), tp('ویتامین‌ها')] }
      ]
    };
  }
  if (k === 'goals') {
    return {
      goals: [
        { id: rid(), title: 'معدل بالای ۱۷ در این ترم', why: 'برای رسیدن به رتبه‌ی خوب در امتحان علوم پایه', cat: 'study', deadline: '2027-01-25', mode: 'ms', target: 0, current: 0, unit: '', ms: [{ id: rid(), t: 'برنامه‌ی مطالعه‌ی هفتگی ثابت', d: true }, { id: rid(), t: 'خلاصه‌نویسی همه‌ی درس‌ها تا میان‌ترم', d: false }, { id: rid(), t: 'حل تست‌های سال‌های قبل', d: false }, { id: rid(), t: 'دو دور مرور پیش از پایان‌ترم', d: false }], done: false, notes: '', created: Date.now(), sample: true },
        { id: rid(), title: 'خواندن ۱۲ کتاب غیردرسی در سال', why: 'ذهن تازه و استراحت از درس', cat: 'personal', deadline: '2027-03-20', mode: 'num', target: 12, current: 3, unit: 'کتاب', ms: [], done: false, notes: '', created: Date.now(), sample: true }
      ]
    };
  }
  if (k === 'term') {
    const c = (title, day, start, end, room, color) => ({ id: rid(), title, day, start, end, room, teacher: '', color, cat: 'study', sample: true });
    const dl = (title, type, n, course) => ({ id: rid(), title, type, date: addD(t, n), time: '', course, done: false, sample: true });
    return {
      name: 'ترم پاییز ۱۴۰۵',
      start: '2026-09-20',
      end: '2027-01-25',
      showInDay: true,
      classes: [
        c('آناتومی (نظری)', 6, '08:00', '10:00', 'کلاس ۲۰۴', '#2F6FDB'),
        c('فیزیولوژی', 6, '10:30', '12:30', 'کلاس ۲۰۴', '#C2417A'),
        c('بیوشیمی', 0, '08:00', '10:00', 'کلاس ۱۰۲', '#2E9E6B'),
        c('بافت‌شناسی (عملی)', 1, '13:30', '15:30', 'آزمایشگاه ۳', '#7A5AC8'),
        c('آناتومی (عملی)', 2, '10:00', '12:00', 'سالن تشریح', '#2F6FDB'),
        c('فیزیک پزشکی', 3, '08:00', '10:00', 'کلاس ۱۰۵', '#D9822B')
      ],
      deadlines: [
        dl('گزارش آزمایشگاه بافت‌شناسی', 'تکلیف', 4, 'بافت‌شناسی (عملی)'),
        dl('کوئیز بیوشیمی', 'کوئیز', 6, 'بیوشیمی'),
        dl('میان‌ترم آناتومی', 'میان‌ترم', 12, 'آناتومی (نظری)'),
        dl('سمینار فیزیولوژی قلب', 'ارائه', 19, 'فیزیولوژی')
      ]
    };
  }
  if (k === 'inbox') return { items: [] };
  return emptyD[k]();
}

export function itemsOn(d) {
  const b = B(d);
  const out = b.tasks.filter((t) => t.date === d).map((t) => ({ ...t, kind: 't' }));
  const rd = b.routines[d] || [];
  const w = dow(d);
  for (const r of S.settings.routines) {
    if (r.days.includes(w)) {
      out.push({ id: 'r:' + r.id, rid: r.id, date: d, title: r.title, cat: r.cat, prio: r.prio || 1, start: r.start || '', end: r.end || '', subs: [], done: rd.includes(r.id), kind: 'r' });
    }
  }
  const tm = S.D.term;
  if (tm && tm.showInDay !== false) {
    if ((!tm.start || d >= tm.start) && (!tm.end || d <= tm.end)) {
      for (const c of tm.classes) {
        if (c.sample || c.day !== w) continue;
        out.push({ id: 'c:' + c.id, date: d, title: c.title, cat: c.cat || 'study', prio: 1, start: c.start || '', end: c.end || '', subs: [], done: rd.includes('c:' + c.id), kind: 'c', room: c.room });
      }
    }
    for (const x of tm.deadlines) {
      if (x.sample || x.date !== d) continue;
      out.push({ id: 'dl:' + x.id, date: d, title: x.title, cat: x.cat || 'study', prio: 2, start: x.time || '', end: '', subs: [], done: !!x.done, kind: 'dl', dtype: x.type });
    }
  }
  return out;
}

export function sortItems(a) {
  const s = S.settings.sort;
  const co = Object.fromEntries(S.settings.cats.map((c, i) => [c.id, i]));
  const tm = (x) => (x.start ? toMin(x.start) : 9999);
  return a.sort((x, y) => {
    if (s === 'prio') return y.prio - x.prio || tm(x) - tm(y);
    if (s === 'cat') return (co[x.cat] ?? 99) - (co[y.cat] ?? 99) || tm(x) - tm(y);
    if (!x.start && !y.start) return (x.order ?? 999999) - (y.order ?? 999999) || y.prio - x.prio || (x.created || 0) - (y.created || 0);
    return tm(x) - tm(y) || y.prio - x.prio || (x.created || 0) - (y.created || 0);
  });
}

export const findTask = (id, d) => B(d).tasks.find((t) => t.id === id);

/** Item-level merge for week buckets so offline edits on 2 devices don't clobber each other */
export function mergeWeekBuckets(localB, remoteB) {
  const L = normB(localB);
  const R = normB(remoteB);
  const out = emptyB();

  // Merge tasks by ID (keep newer updatedAt/created, preserve done/spent)
  const tMap = new Map();
  for (const t of R.tasks) tMap.set(t.id, t);
  for (const t of L.tasks) {
    const ex = tMap.get(t.id);
    if (!ex) {
      tMap.set(t.id, t);
    } else {
      const lts = t.updatedAt || t.created || 0;
      const rts = ex.updatedAt || ex.created || 0;
      tMap.set(t.id, lts >= rts ? t : ex);
    }
  }
  out.tasks = [...tMap.values()];

  // Union habits and routines per date
  const mergeSetMap = (a, b) => {
    const res = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      res[k] = [...new Set([...(b[k] || []), ...(a[k] || [])])];
    }
    return res;
  };
  out.habits = mergeSetMap(L.habits, R.habits);
  out.habitSkip = mergeSetMap(L.habitSkip || {}, R.habitSkip || {});
  out.routines = mergeSetMap(L.routines, R.routines);
  out.habitNum = {};
  for (const d of new Set([...Object.keys(L.habitNum || {}), ...Object.keys(R.habitNum || {})])) {
    out.habitNum[d] = { ...((R.habitNum || {})[d] || {}) };
    for (const [hid, cnt] of Object.entries((L.habitNum || {})[d] || {})) {
      out.habitNum[d][hid] = Math.max(out.habitNum[d][hid] || 0, cnt || 0);
    }
  }

  // Merge goals by id per week key
  for (const k of new Set([...Object.keys(L.goals), ...Object.keys(R.goals)])) {
    const gm = new Map();
    for (const g of R.goals[k] || []) gm.set(g.id, g);
    for (const g of L.goals[k] || []) gm.set(g.id, g);
    out.goals[k] = [...gm.values()];
  }

  // Merge study sessions by id per date
  for (const k of new Set([...Object.keys(L.st), ...Object.keys(R.st)])) {
    const sm = new Map();
    for (const s of R.st[k] || []) sm.set(s.id, s);
    for (const s of L.st[k] || []) sm.set(s.id, s);
    out.st[k] = [...sm.values()];
  }

  // Merge focus minutes (keep max per category per day)
  for (const d of new Set([...Object.keys(L.focus), ...Object.keys(R.focus)])) {
    out.focus[d] = { ...(R.focus[d] || {}) };
    for (const [cat, mins] of Object.entries(L.focus[d] || {})) {
      out.focus[d][cat] = Math.max(out.focus[d][cat] || 0, mins || 0);
    }
  }

  // Merge notes & journals (prefer non-empty local, fallback remote)
  out.notes = { ...R.notes, ...Object.fromEntries(Object.entries(L.notes).filter(([, v]) => v)) };
  out.jr = { ...R.jr };
  for (const [d, lj] of Object.entries(L.jr)) {
    out.jr[d] = out.jr[d] ? merge(clone(out.jr[d]), lj) : lj;
  }

  return out;
}

export function habitCount(h, d) {
  return ((B(d).habitNum || {})[d] || {})[h.id] || 0;
}

export function isHabitSkipped(h, d) {
  return ((B(d).habitSkip || {})[d] || []).includes(h.id);
}

export function isHabitDone(h, d) {
  if (h.type === 'num') {
    return habitCount(h, d) >= (h.goalNum || 1);
  }
  return (B(d).habits[d] || []).includes(h.id);
}

export function plannedMin(t) {
  if (t.est && t.est > 0) return t.est;
  if (t.start && t.end) {
    const diff = toMin(t.end) - toMin(t.start);
    return diff > 0 ? diff : 0;
  }
  return 0;
}

export function safeUrl(u) {
  if (!u || typeof u !== 'string') return '';
  const s = u.trim();
  return /^https?:\/\//i.test(s) ? s : '';
}
