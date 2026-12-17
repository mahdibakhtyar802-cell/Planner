const CACHE = 'planner-v3.6.0-20261217';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './config.js',
  './css/tokens.css',
  './css/base.css',
  './css/layout.css',
  './css/views.css',
  './js/app.js',
  './js/core/date.js',
  './js/core/state.js',
  './js/core/storage.js',
  './js/core/quick-parse.js',
  './js/core/sync.js',
  './js/ui/icons.js',
  './js/ui/composer.js',
  './js/ui/editor.js',
  './js/ui/settings.js',
  './js/features/pomodoro.js',
  './js/features/reminders.js',
  './js/features/ics-export.js',
  './js/features/ux.js',
  './js/features/wizard.js',
  './js/features/focus-mode.js',
  './js/features/web-push.js',
  './js/features/auto-schedule.js',
  './js/views/day.js',
  './js/views/week.js',
  './js/views/month.js',
  './js/views/inbox.js',
  './js/views/stats.js',
  './js/views/planner.js',
  './js/views/projects-logbook.js',
  './vendor/supabase.js',
  './fonts/vazirmatn-arabic-wght-normal.woff2',
  './fonts/vazirmatn-latin-wght-normal.woff2',
  './fonts/lalezar-arabic-400-normal.woff2',
  './fonts/lalezar-latin-400-normal.woff2',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/maskable-192.png',
  './icons/maskable-512.png',
  './icons/apple-touch-icon.png',
  './icons/badge-96.png',
  './icons/favicon-32.png',
  './icons/favicon-64.png',
  './icons/sc-new.png',
  './icons/sc-week.png',
  './icons/sc-study.png',
  './icons/sc-term.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // Never cache cross-origin or Supabase API calls
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/rest/v1/') || url.pathname.includes('/auth/v1/') || url.pathname.includes('/realtime/v1/')) {
    return;
  }

  // Network-First for HTML navigations & config.js
  if (req.mode === 'navigate' || url.pathname.endsWith('/config.js') || url.pathname.endsWith('/index.html')) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() =>
          caches.match(req).then(
            (cached) =>
              cached ||
              caches.match('./index.html') ||
              new Response('<h1>آفلاین</h1><p>لطفاً پس از اتصال به اینترنت دوباره تلاش کن.</p>', {
                status: 503,
                headers: { 'Content-Type': 'text/html; charset=utf-8' }
              })
          )
        )
    );
    return;
  }

  // Cache-First for immutable static assets (fonts, icons, vendor)
  if (url.pathname.includes('/fonts/') || url.pathname.includes('/icons/') || url.pathname.includes('/vendor/')) {
    e.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req).then((res) => {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
    return;
  }

  // Stale-While-Revalidate for CSS, JS, and manifest
  e.respondWith(
    caches.match(req).then((cached) => {
      const net = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => cached);
      return cached || net;
    })
  );
});

// Real background Web Push handler (triggered by Supabase Edge Function)
self.addEventListener('push', (e) => {
  let payload = { title: 'یادآور برنامه‌ریز', body: 'وقت انجام کار ثبت‌شده است.', url: './' };
  try {
    if (e.data) payload = Object.assign(payload, e.data.json());
  } catch {
    if (e.data) payload.body = e.data.text();
  }
  e.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: './icons/icon-192.png',
      badge: './icons/badge-96.png',
      dir: 'rtl',
      lang: 'fa',
      data: { url: payload.url || './' }
    })
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const targetUrl = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) {
          client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
