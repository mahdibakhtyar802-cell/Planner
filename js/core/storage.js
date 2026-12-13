import { bkey, clone } from './date.js';
import { DOCS, emptyB, normB, S } from './state.js';

let quotaWarned = false;
let onSyncMark = () => {};
let onQuotaError = () => {};

export function setStorageHooks({ syncMark, quotaError } = {}) {
  if (syncMark) onSyncMark = syncMark;
  if (quotaError) onQuotaError = quotaError;
}

export const lsGet = (k) => {
  try {
    const v = localStorage.getItem('pl1:' + k);
    return v ? JSON.parse(v) : null;
  } catch {
    return null;
  }
};

export const lsSet = (k, v) => {
  try {
    localStorage.setItem('pl1:' + k, JSON.stringify(v));
    return true;
  } catch (e) {
    if (!quotaWarned && (e?.name === 'QuotaExceededError' || e?.code === 22)) {
      quotaWarned = true;
      onQuotaError();
    }
    return false;
  }
};

export const lsDel = (k) => {
  try {
    localStorage.removeItem('pl1:' + k);
  } catch {}
};

export const lsKeys = () => {
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith('pl1:'))
      .map((k) => k.slice(4));
  } catch {
    return [];
  }
};

export const dirty = new Set();
let saveT = null;
export let settingsSaved = false;

export function setSettingsSaved(val) {
  settingsSaved = !!val;
}

export function markDirty(k) {
  dirty.add(k);
  if (!settingsSaved) dirty.add('settings');
  clearTimeout(saveT);
  saveT = setTimeout(flush, 400);
}

export function flush() {
  clearTimeout(saveT);
  const keys = [...dirty];
  dirty.clear();
  for (const k of keys) {
    const data = k === 'settings' ? S.settings : S.D[k] || S.B[k];
    if (!data) continue;
    const snap = clone(data);
    lsSet(k, snap);
    onSyncMark(k);
    if (k === 'settings') settingsSaved = true;
  }
}

export const markL = (b) => {
  Object.defineProperty(b, '__l', { enumerable: false, value: 1, configurable: true });
  return b;
};

const loadP = {};
export function loadKey(k) {
  if (S.B[k] && S.B[k].__l) return Promise.resolve();
  if (loadP[k]) return loadP[k];
  const pr = Promise.resolve().then(() => {
    const d = lsGet(k);
    let nb = normB(d);
    const cur = S.B[k];
    if (cur && !d && (cur.tasks.length || Object.keys(cur.goals).length || Object.keys(cur.habits).length)) {
      nb = normB(clone(cur));
    }
    S.B[k] = markL(nb);
  });
  loadP[k] = pr;
  pr.finally(() => {
    if (loadP[k] === pr) delete loadP[k];
  });
  return pr;
}

export async function ensure(dates) {
  const ks = [...new Set(dates.map(bkey))].filter((k) => !(S.B[k] && S.B[k].__l));
  if (!ks.length) return false;
  await Promise.all(ks.map(loadKey));
  return true;
}

export function allWeeks() {
  flush();
  const m = {};
  lsKeys()
    .filter((k) => /^w-/.test(k))
    .forEach((k) => {
      m[k] = normB(lsGet(k));
    });
  for (const [k, b] of Object.entries(S.B)) m[k] = b;
  return m;
}

export function localSyncKeys() {
  return lsKeys()
    .filter((k) => k === 'settings' || /^w-\d{4}-\d{2}-\d{2}$/.test(k) || DOCS.includes(k))
    .filter((k) => lsGet(k) != null);
}
