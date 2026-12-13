import { $, clone, esc, fa, fmtAt } from './date.js';
import { DOCS, mergeWeekBuckets, normB, normDoc, S, sanitizeSettings } from './state.js';
import { dirty, flush, localSyncKeys, lsDel, lsGet, lsSet, markL, setSettingsSaved } from './storage.js';
import { SYNC_ICON } from '../ui/icons.js';

const SYNC_TABLE = 'planner_docs';

export const syncCfg = () => {
  const c = window.PLANNER_SYNC || {};
  if (c.url && c.key) {
    return { url: String(c.url).trim().replace(/\/+$/, ''), key: String(c.key).trim(), baked: true };
  }
  const l = lsGet('syncCfg');
  return l && l.url && l.key ? l : null;
};

export const SY = {
  sb: null,
  user: null,
  state: 'off',
  err: '',
  chan: null,
  pushT: null,
  pullT: null,
  loading: null,
  pulling: false,
  pushing: false,
  pushQueued: false,
  fail: 0,
  lastOk: lsGet('syncLastOk') || 0,
  pendingRender: false,
  mergeRes: null,
  form: { email: '', msg: '', busy: false },
  meta: Object.assign({ uid: null, last: null, dirty: {}, seen: {}, resetSeen: 0 }, lsGet('__sync') || {})
};

let hooks = {
  render: () => {},
  renderTop: () => {},
  applyLook: () => {},
  schedPush: () => {},
  drawSettings: () => {},
  getStab: () => 'general',
  toast: () => {}
};

export function setSyncHooks(h) {
  hooks = { ...hooks, ...h };
}

export const syncable = (k) => k === 'settings' || /^w-\d{4}-\d{2}-\d{2}$/.test(k) || DOCS.includes(k);

function syncSaveMeta() {
  lsSet('__sync', SY.meta);
}

function updateCursor(updatedAt) {
  if (updatedAt && (!SY.meta.last || updatedAt > SY.meta.last)) {
    SY.meta.last = updatedAt;
  }
}

export function syncMark(k) {
  if (!syncable(k)) return;
  SY.meta.dirty[k] = Date.now();
  syncSaveMeta();
  paintSync();
  if (SY.user) {
    clearTimeout(SY.pushT);
    SY.pushT = setTimeout(syncPush, 1000);
  }
}

export const syncLabel = () =>
  ({
    ok: 'هم‌گام است',
    busy: 'در حال هم‌گام‌سازی…',
    offline: 'بدون اینترنت؛ تغییرها در صف ارسال‌اند',
    error: 'هم‌گام‌سازی انجام نشد',
    loggedout: 'وارد حساب نشده‌ای',
    off: 'هم‌گام‌سازی خاموش است',
    init: 'در حال اتصال…'
  })[SY.state] || '';

export function syncBtnHtml() {
  if (!syncCfg()) return '';
  const st = SY.state === 'loggedout' || SY.state === 'off' || SY.state === 'init' ? 'out' : SY.state;
  const pending = SY.user ? Object.keys(SY.meta.dirty).length : 0;
  return `<button class="iconbtn syncbtn s-${st}" id="syncBtn" data-act="settings" data-tab="sync" title="${syncLabel()}" aria-label="هم‌گام‌سازی: ${syncLabel()}">
    ${SYNC_ICON[st] || SYNC_ICON.out}
    <span class="sync-dot" aria-hidden="true"></span>
    ${pending ? `<span class="sync-cnt num" aria-label="${fa(pending)} تغییر در صف">${fa(pending)}</span>` : ''}
  </button>`;
}

export function paintSync() {
  const b = $('#syncBtn');
  if (b) b.outerHTML = syncBtnHtml();
  const s = $('#syncStatus');
  if (s) s.innerHTML = syncStatusHtml();
}

export function setSyncState(s, err) {
  SY.state = s;
  SY.err = err || '';
  paintSync();
}

export function syncStatusHtml() {
  const cls = SY.state === 'ok' ? 'okline' : SY.state === 'error' ? 'perr' : '';
  const pending = Object.keys(SY.meta.dirty).length;
  return `<span class="${cls}">${syncLabel()}</span>${SY.err ? ` <span class="muted">(${esc(SY.err)})</span>` : ''}${
    SY.lastOk ? `<br><small class="muted num">آخرین هم‌گام‌سازی موفق: ${fmtAt(SY.lastOk)}</small>` : ''
  }${pending && SY.user ? `<br><small class="muted num">${fa(pending)} بخش در صف ارسال</small>` : ''}`;
}

const isNetErr = (e) => {
  const m = String((e && (e.message || e)) || '');
  return !navigator.onLine || /Failed to fetch|NetworkError|Load failed|network|fetch|timeout|ECONN|status of 0/i.test(m) || (e && (e.status === 0 || e.name === 'AuthRetryableFetchError'));
};

export function syncErrText(e) {
  const c = (e && e.code) || '';
  const m = String((e && e.message) || '');
  if (c === 'invalid_credentials' || /Invalid login credentials/i.test(m)) return 'ایمیل یا رمز درست نیست.';
  if (c === 'user_already_exists' || /already registered|already exists/i.test(m)) return 'با این ایمیل قبلاً حساب ساخته شده؛ «ورود» را بزن.';
  if (c === 'weak_password' || /Password should be/i.test(m)) return 'رمز باید دست‌کم ۶ کاراکتر باشد.';
  if (c === 'email_not_confirmed' || /Email not confirmed/i.test(m)) return 'ایمیل هنوز تأیید نشده؛ لینک تأیید را در ایمیلت بزن، یا در Supabase گزینه‌ی Confirm email را خاموش کن.';
  if (c === 'signup_disabled' || /Signups not allowed|signups are disabled/i.test(m)) return 'ثبت‌نام تازه در سرور بسته است؛ با حساب خودت وارد شو.';
  if (c === 'email_address_invalid' || /invalid.*email|email.*invalid/i.test(m)) return 'ایمیل معتبر نیست.';
  if (c === 'over_request_rate_limit' || c === 'over_email_send_rate_limit' || /rate limit/i.test(m)) return 'درخواست‌ها زیاد شد؛ چند دقیقه بعد دوباره امتحان کن.';
  if (c === '42P01' || /relation .* does not exist|Could not find the table/i.test(m)) return 'جدول planner_docs در Supabase ساخته نشده؛ فایل supabase-migration.sql را اجرا کن.';
  if (c === '42501' || /row-level security|permission denied/i.test(m)) return 'سرور اجازه‌ی ذخیره نداد؛ سیاست‌های RLS را بررسی کن.';
  if (/Invalid API key|No API key|JWT|apikey/i.test(m)) return 'کلید Supabase درست نیست؛ نشانی و کلید را بررسی کن.';
  if (/paused|project.*inactive/i.test(m)) return 'پروژه‌ی Supabase متوقف شده؛ در داشبورد Supabase آن را Restore کن.';
  if (isNetErr(e)) return 'اتصال به سرور برقرار نشد؛ اینترنت یا فیلترشکن را بررسی کن.';
  return m.slice(0, 140) || 'خطای ناشناخته';
}

function loadSupabase() {
  if (window.supabase && window.supabase.createClient) return Promise.resolve();
  if (SY.loading) return SY.loading;
  return (SY.loading = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'vendor/supabase.js';
    s.async = true;
    s.onload = () => res();
    s.onerror = () => {
      SY.loading = null;
      rej(new Error('lib'));
    };
    document.head.appendChild(s);
  }));
}

export async function syncInit() {
  const c = syncCfg();
  if (!c) {
    setSyncState('off');
    return;
  }
  setSyncState('init');
  try {
    await loadSupabase();
  } catch {
    setSyncState('error', 'کتابخانه‌ی هم‌گام‌سازی بار نشد');
    return;
  }
  try {
    SY.sb = window.supabase.createClient(c.url, c.key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'pl1-auth' }
    });
  } catch {
    setSyncState('error', 'نشانی یا کلید Supabase درست نیست');
    return;
  }

  SY.sb.auth.onAuthStateChange((_ev, session) => {
    const u = (session && session.user) || null;
    const prev = SY.user;
    SY.user = u;
    if (!u) {
      syncStop();
      setSyncState('loggedout');
      if ($('#setDlg').open && hooks.getStab() === 'sync') hooks.drawSettings();
      return;
    }
    if (!prev || prev.id !== u.id) setTimeout(syncStart, 0);
  });

  try {
    const { data } = await SY.sb.auth.getSession();
    if (!data || !data.session) setSyncState('loggedout');
  } catch {
    setSyncState('loggedout');
  }
}

async function fetchAll(since) {
  const out = [];
  for (let from = 0; ; from += 500) {
    let q = SY.sb.from(SYNC_TABLE).select('key,data,updated_at').eq('user_id', SY.user.id);
    if (since) q = q.gt('updated_at', since);
    const { data, error } = await q.order('updated_at', { ascending: true }).range(from, from + 499);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 500) break;
  }
  return out;
}

function dropSamples() {
  if (!S.sample) return;
  S.sample = false;
  for (const k of Object.keys(S.B)) if (!lsGet(k)) delete S.B[k];
  DOCS.forEach((k) => {
    if (!lsGet(k)) S.D[k] = normDoc(k, {});
  });
}

export function requestRender(force) {
  const ae = document.activeElement;
  const typing =
    ae &&
    /INPUT|TEXTAREA/.test(ae.tagName) &&
    $('#main').contains(ae) &&
    String(ae.value || '').length > 0 &&
    ae.type !== 'checkbox';
  if (!force && (typing || document.querySelector('dialog[open]'))) {
    SY.pendingRender = true;
    return;
  }
  SY.pendingRender = false;
  hooks.render();
}

export function reloadFromLocal() {
  flush();
  const s = lsGet('settings');
  S.settings = sanitizeSettings(s || {});
  setSettingsSaved(!!s);
  S.sample = false;
  S.B = {};
  DOCS.forEach((k) => {
    S.D[k] = normDoc(k, lsGet(k) || {});
  });
  // Migrate legacy settings.push -> reminders doc seamlessly
  if (s && s.push && Object.keys(s.push).length && !Object.keys(S.D.reminders.items).length) {
    S.D.reminders.items = clone(s.push);
    delete S.settings.push;
  }
  hooks.applyLook();
  hooks.schedPush();
  requestRender(true);
}

function applyRow(r, force) {
  const k = r.key;
  if (k === '__reset') {
    const at = (r.data && r.data.at) || 0;
    if (at > (SY.meta.resetSeen || 0)) {
      SY.meta.resetSeen = at;
      localSyncKeys().forEach((x) => lsDel(x));
      SY.meta.dirty = {};
      SY.meta.seen = {};
      reloadFromLocal();
    }
    return true;
  }
  if (!syncable(k) || r.data == null) return false;
  if (!force && SY.meta.seen[k] === r.updated_at) return false;

  // Item-level merge for dirty week buckets instead of blindly overwriting or relying on client clock!
  const isLocalDirty = !force && (dirty.has(k) || !!SY.meta.dirty[k]);
  if (isLocalDirty) {
    if (/^w-/.test(k)) {
      const merged = mergeWeekBuckets(lsGet(k) || S.B[k], r.data);
      lsSet(k, merged);
      S.B[k] = markL(merged);
      SY.meta.seen[k] = r.updated_at;
      SY.meta.dirty[k] = Date.now(); // push merged version back
      return true;
    }
    // For non-week docs that are actively dirty locally, let syncPush settle first
    return false;
  }

  delete SY.meta.dirty[k];
  SY.meta.seen[k] = r.updated_at;
  lsSet(k, r.data);
  dropSamples();

  if (k === 'settings') {
    S.settings = sanitizeSettings(clone(r.data));
    setSettingsSaved(true);
    hooks.applyLook();
    hooks.schedPush();
  } else if (DOCS.includes(k)) {
    S.D[k] = normDoc(k, clone(r.data));
    if (k === 'reminders') hooks.schedPush();
  } else {
    S.B[k] = markL(normB(clone(r.data)));
  }
  return true;
}

function syncAskMerge() {
  return new Promise((res) => {
    SY.mergeRes = res;
    $('#infoDlg').innerHTML = `<div class="dlg"><header><h2>هم این دستگاه اطلاعات دارد، هم حسابت</h2></header><div class="body">
      <p style="margin:0">در حسابت از قبل برنامه ذخیره شده است. کدام را نگه داریم؟</p>
      <button type="button" class="btn pri choice" data-act="mergeRemote"><b>اطلاعات حساب را بیاور (پیشنهادی)</b><small>برای وقتی که این دستگاه دوم است. بخش‌هایی که فقط روی این دستگاه هستند هم ادغام می‌شوند.</small></button>
      <button type="button" class="btn choice" data-act="mergeLocal"><b>اطلاعات همین دستگاه را بفرست</b><small>جاهایی که هر دو دارند، نسخه‌ی این دستگاه جایگزین نسخه‌ی حساب می‌شود.</small></button>
    </div></div>`;
    $('#infoDlg').showModal();
  });
}

export async function syncStart() {
  if (!SY.user) return;
  setSyncState('busy');
  if ($('#setDlg').open && hooks.getStab() === 'sync') hooks.drawSettings();
  try {
    flush();
    if (SY.meta.uid !== SY.user.id) {
      const remote = await fetchAll(null);
      const rs = remote.filter((r) => r.key !== '__reset');
      SY.meta = { uid: SY.user.id, last: null, dirty: {}, seen: {}, resetSeen: Date.now() };
      const local = localSyncKeys();
      const localReal = !!lsGet('settings');
      const now = Date.now();
      if (!rs.length) {
        if (localReal) local.forEach((k) => (SY.meta.dirty[k] = now));
      } else if (!localReal) {
        local.forEach((k) => lsDel(k));
        rs.forEach((r) => applyRow(r, true));
        reloadFromLocal();
      } else {
        const choice = await syncAskMerge();
        const rk = new Set(rs.map((r) => r.key));
        if (choice === 'remote') {
          rs.forEach((r) => applyRow(r, true));
          local.filter((k) => !rk.has(k)).forEach((k) => (SY.meta.dirty[k] = now));
        } else {
          local.forEach((k) => (SY.meta.dirty[k] = now));
          rs.filter((r) => !local.includes(r.key)).forEach((r) => applyRow(r, true));
        }
        reloadFromLocal();
      }
      remote.forEach((r) => updateCursor(r.updated_at));
      syncSaveMeta();
      hooks.toast(rs.length ? 'برنامه‌ات از حساب آمد' : 'هم‌گام‌سازی روشن شد');
    } else {
      await syncPull();
    }
    syncSubscribe();
    await syncPush();
    if (SY.state === 'busy') setSyncState('ok');
  } catch (e) {
    setSyncState(isNetErr(e) ? 'offline' : 'error', syncErrText(e));
    clearTimeout(SY.pullT);
    SY.pullT = setTimeout(syncStart, 30000);
  }
  if ($('#setDlg').open && hooks.getStab() === 'sync') hooks.drawSettings();
}

export async function syncPull() {
  if (!SY.user || !SY.sb || SY.pulling || !navigator.onLine) return;
  SY.pulling = true;
  try {
    const rows = await fetchAll(SY.meta.last);
    let ch = false;
    for (const r of rows) {
      if (applyRow(r, false)) ch = true;
      updateCursor(r.updated_at);
    }
    syncSaveMeta();
    if (ch) requestRender();
    SY.lastOk = Date.now();
    lsSet('syncLastOk', SY.lastOk);
    if (SY.state !== 'busy') setSyncState('ok');
  } catch (e) {
    setSyncState(isNetErr(e) ? 'offline' : 'error', syncErrText(e));
  } finally {
    SY.pulling = false;
  }
}

export async function syncPush() {
  if (!SY.user || !SY.sb) return;
  if (SY.pushing) {
    SY.pushQueued = true;
    return;
  }
  flush();
  const keys = Object.keys(SY.meta.dirty).filter(syncable);
  if (!keys.length) {
    if (SY.state === 'busy' || SY.state === 'offline') setSyncState('ok');
    return;
  }
  if (!navigator.onLine) {
    setSyncState('offline');
    return;
  }

  SY.pushing = true;
  setSyncState('busy');
  try {
    for (let i = 0; i < keys.length; i += 40) {
      const part = keys.slice(i, i + 40);
      const stamps = {};
      const rows = [];
      const dels = [];
      part.forEach((k) => {
        stamps[k] = SY.meta.dirty[k];
        const v = lsGet(k);
        if (v == null) dels.push(k);
        else rows.push({ user_id: SY.user.id, key: k, data: v, client_ts: new Date(stamps[k]).toISOString() });
      });

      if (rows.length) {
        const { data, error } = await SY.sb
          .from(SYNC_TABLE)
          .upsert(rows, { onConflict: 'user_id,key' })
          .select('key,updated_at');
        if (error) throw error;
        (data || []).forEach((r) => {
          SY.meta.seen[r.key] = r.updated_at;
          updateCursor(r.updated_at);
          if (SY.meta.dirty[r.key] === stamps[r.key]) delete SY.meta.dirty[r.key];
        });
      }
      if (dels.length) {
        const { error } = await SY.sb.from(SYNC_TABLE).delete().eq('user_id', SY.user.id).in('key', dels);
        if (error) throw error;
        dels.forEach((k) => {
          if (SY.meta.dirty[k] === stamps[k]) delete SY.meta.dirty[k];
        });
      }
    }
    SY.fail = 0;
    SY.lastOk = Date.now();
    lsSet('syncLastOk', SY.lastOk);
    syncSaveMeta();
    setSyncState('ok');
  } catch (e) {
    SY.fail++;
    syncSaveMeta();
    setSyncState(isNetErr(e) ? 'offline' : 'error', syncErrText(e));
    clearTimeout(SY.pushT);
    SY.pushT = setTimeout(syncPush, Math.min(300000, 5000 * 2 ** Math.min(SY.fail, 6)));
  } finally {
    SY.pushing = false;
    if (SY.pushQueued || (SY.state === 'ok' && Object.keys(SY.meta.dirty).length)) {
      SY.pushQueued = false;
      clearTimeout(SY.pushT);
      SY.pushT = setTimeout(syncPush, 600);
    }
  }
}

export function syncSubscribe() {
  if (SY.chan || !SY.user) return;
  const uid = SY.user.id;
  SY.chan = SY.sb
    .channel('planner-' + uid)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: SYNC_TABLE, filter: 'user_id=eq.' + uid },
      (p) => {
        if (p.eventType === 'DELETE') {
          const oldKey = p.old && p.old.key;
          if (oldKey && syncable(oldKey) && !SY.meta.dirty[oldKey]) {
            lsDel(oldKey);
            if (/^w-/.test(oldKey)) delete S.B[oldKey];
            else if (DOCS.includes(oldKey)) S.D[oldKey] = normDoc(oldKey, {});
            requestRender();
          }
          return;
        }
        const r = p && p.new;
        if (!r || !r.key || (r.user_id && r.user_id !== uid)) return;
        if (applyRow(r, false)) requestRender();
        updateCursor(r.updated_at);
        syncSaveMeta();
      }
    )
    .subscribe((st) => {
      if (st === 'SUBSCRIBED') syncPull();
    });
}

export function syncStop() {
  clearTimeout(SY.pushT);
  clearTimeout(SY.pullT);
  if (SY.chan && SY.sb) {
    try {
      SY.sb.removeChannel(SY.chan);
    } catch {}
  }
  SY.chan = null;
}

export async function syncResetRemote() {
  if (!SY.user || !SY.sb) return;
  try {
    await SY.sb.from(SYNC_TABLE).delete().eq('user_id', SY.user.id);
    const at = Date.now();
    SY.meta.resetSeen = at;
    await SY.sb.from(SYNC_TABLE).upsert([{ user_id: SY.user.id, key: '__reset', data: { at } }], { onConflict: 'user_id,key' });
    SY.meta.dirty = {};
    SY.meta.seen = {};
    syncSaveMeta();
  } catch (e) {
    hooks.toast('پاک کردن اطلاعات حساب انجام نشد: ' + syncErrText(e));
  }
}

async function syncAuth(kind) {
  const email = ($('#sy-email').value || '').trim();
  const pw = $('#sy-pass').value || '';
  SY.form.email = email;
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    SY.form.msg = 'ایمیل را درست وارد کن.';
    hooks.drawSettings();
    return;
  }
  if (pw.length < 6) {
    SY.form.msg = 'رمز باید دست‌کم ۶ کاراکتر باشد.';
    hooks.drawSettings();
    return;
  }
  if (!SY.sb) {
    await syncInit();
    if (!SY.sb) {
      SY.form.msg = SY.err || 'اتصال برقرار نشد.';
      hooks.drawSettings();
      return;
    }
  }
  SY.form.busy = true;
  SY.form.msg = '';
  hooks.drawSettings();
  try {
    const r =
      kind === 'up'
        ? await SY.sb.auth.signUp({ email, password: pw })
        : await SY.sb.auth.signInWithPassword({ email, password: pw });
    if (r.error) throw r.error;
    if (kind === 'up' && !r.data.session) {
      SY.form.msg = 'حساب ساخته شد، ولی سرور تأیید ایمیل می‌خواهد. لینک ایمیلت را بزن یا Confirm email را در Supabase خاموش کن.';
    } else {
      SY.form.msg = '';
    }
  } catch (e) {
    SY.form.msg = syncErrText(e);
  }
  SY.form.busy = false;
  hooks.drawSettings();
}

export function syncTab() {
  const c = syncCfg();
  if (!c) {
    return `<p style="margin:0">با هم‌گام‌سازی، برنامه روی گوشی و کامپیوتر یکی می‌شود.</p>
      <p class="muted" style="margin:0;font-size:.88em">نشانی پروژه و کلید عمومی Supabase را اینجا وارد کن.</p>
      <label class="fld"><span>نشانی پروژه (Project URL)</span><input id="sy-url" dir="ltr" placeholder="https://xxxx.supabase.co" autocomplete="off"></label>
      <label class="fld"><span>کلید عمومی (publishable یا anon)</span><input id="sy-key" dir="ltr" placeholder="sb_publishable_..." autocomplete="off"></label>
      <button type="button" class="btn pri" data-act="syncCfgSave">اتصال</button>`;
  }
  if (!SY.user) {
    return `<p style="margin:0">با ایمیل و رمز وارد شو تا برنامه روی همه‌ی دستگاه‌هایت یکی شود.</p>
      <p id="syncStatus" style="margin:0">${syncStatusHtml()}</p>
      <label class="fld"><span>ایمیل</span><input id="sy-email" type="email" dir="ltr" autocomplete="username" value="${esc(SY.form.email)}" placeholder="you@example.com"></label>
      <label class="fld"><span>رمز (دست‌کم ۶ کاراکتر)</span><input id="sy-pass" type="password" dir="ltr" autocomplete="current-password"></label>
      ${SY.form.msg ? `<p class="perr" role="alert" style="margin:0">${esc(SY.form.msg)}</p>` : ''}
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button type="button" class="btn pri" data-act="syncIn" ${SY.form.busy ? 'disabled' : ''}>${SY.form.busy ? 'صبر کن…' : 'ورود'}</button>
        <button type="button" class="btn" data-act="syncUp" ${SY.form.busy ? 'disabled' : ''}>ساخت حساب</button>
      </div>
      <p class="muted" style="margin:0;font-size:.85em">نکته امنیتی: چون این برنامه شخصی است، بعد از ساخت حسابت می‌توانی ثبت‌نام عمومی را در داشبورد Supabase ببندی.${
        c.baked ? '' : ' <button type="button" class="btn sm ghost" data-act="syncCfgClear">تغییر سرور</button>'
      }</p>`;
  }
  return `<p style="margin:0">وارد شده با <b dir="ltr">${esc(SY.user.email || '')}</b></p>
    <p id="syncStatus" style="margin:0">${syncStatusHtml()}</p>
    <div style="display:flex;gap:8px;flex-wrap:wrap">
      <button type="button" class="btn" data-act="syncNow">هم‌گام‌سازی الان</button>
      <button type="button" class="btn danger" data-act="syncOut">خروج از حساب</button>
    </div>
    <p class="muted" style="margin:0;font-size:.85em">تغییرات آفلاین به صورت هوشمند (در سطح هر کار و عادت) ادغام می‌شوند تا داده‌ای بازنویسی نشود.</p>`;
}

export function syncClick(act) {
  switch (act) {
    case 'syncIn':
      syncAuth('in');
      return true;
    case 'syncUp':
      syncAuth('up');
      return true;
    case 'syncOut':
      (async () => {
        if (SY.sb) {
          await syncPush();
          await SY.sb.auth.signOut().catch(() => {});
        }
        SY.user = null;
        syncStop();
        setSyncState('loggedout');
        hooks.drawSettings();
        hooks.toast('از حساب خارج شدی؛ اطلاعات روی این دستگاه می‌ماند');
      })();
      return true;
    case 'syncNow':
      (async () => {
        await syncPush();
        await syncPull();
        hooks.toast(SY.state === 'ok' ? 'هم‌گام شد' : syncLabel());
      })();
      return true;
    case 'syncCfgSave': {
      const url = ($('#sy-url').value || '').trim();
      const key = ($('#sy-key').value || '').trim();
      if (!/^https:\/\/[^\s]+$/.test(url) || key.length < 20) {
        hooks.toast('نشانی یا کلید کامل نیست');
        return true;
      }
      lsSet('syncCfg', { url: url.replace(/\/+$/, ''), key });
      SY.sb = null;
      syncInit().then(() => hooks.drawSettings());
      $('#top').dataset.built = '';
      hooks.renderTop();
      return true;
    }
    case 'syncCfgClear':
      lsDel('syncCfg');
      syncStop();
      SY.sb = null;
      SY.user = null;
      setSyncState('off');
      hooks.drawSettings();
      $('#top').dataset.built = '';
      hooks.renderTop();
      return true;
    case 'mergeRemote':
    case 'mergeLocal':
      $('#infoDlg').close();
      if (SY.mergeRes) {
        const r = SY.mergeRes;
        SY.mergeRes = null;
        r(act === 'mergeRemote' ? 'remote' : 'local');
      }
      return true;
    case 'welcomeLogin':
      lsSet('welcomed', 1);
      $('#infoDlg').close();
      return 'openSync';
  }
  return false;
}
