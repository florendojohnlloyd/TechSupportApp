// The service worker of the Tech Support web app (the portal's /fse): opens it without signal, shows the portal's
// notifications and opens their ticket. scripts/publish-web.mjs fills in the three values below and writes the result
// to the portal's app/fse/html.ts (FSE_SW), which serves it at /fse/sw.js. The page's side is src/utils/pwa.js.
// It keeps the app's own page and files only, never data: /api is not touched (the app itself keeps the last list).
const BUILD = '__BUILD__';
const PAGE = '__PAGE__';
const FILES = ['__FILES__'];

const CACHE = `fse-${BUILD}`; // other caches on this address belong to other modules (Sales CRM)
const PAGE_WAIT_MS = 4000;
const inApp = (url) => url.origin === location.origin && (url.pathname === '/fse' || url.pathname.startsWith('/fse/'));
// The open windows of the app, the last used one first.
const appWindows = async () => (await clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((w) => inApp(new URL(w.url)));
// The address in a message, when it is one of the app's own; else the app's first page.
const ownAddress = (address) => {
  try {
    const url = new URL(address, location.origin);
    if (inApp(url)) return url;
  } catch { /* not an address */ }
  return new URL('/fse', location.origin);
};

// All files of this build, or none: with one missing the install fails, the version before stays, and the browser tries again later.
self.addEventListener('install', (e) => e.waitUntil((async () => {
  await (await caches.open(CACHE)).addAll(FILES);
  await self.skipWaiting();
})()));

self.addEventListener('activate', (e) => e.waitUntil((async () => {
  const old = (await caches.keys()).filter((name) => name.startsWith('fse-') && name !== CACHE);
  await Promise.all(old.map((name) => caches.delete(name)));
  await clients.claim();
  for (const w of await appWindows()) w.postMessage({ type: 'fse-build', build: BUILD }); // an older page offers Restart
})()));

// The portal's page first: it checks the sign-in and maintenance, and a redirect to the login page passes through.
// No answer in time, no signal, or an error of the server or its host: the page in here.
async function page(request) {
  const late = new Promise((resolve) => { setTimeout(resolve, PAGE_WAIT_MS); });
  // In airplane mode a phone's fetch can hang instead of failing: nothing to wait for then.
  const res = navigator.onLine !== false && await Promise.race([fetch(request), late]).catch(() => null);
  if (res && res.status < 500) return res;
  return new Response(PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Frame-Options': 'SAMEORIGIN' } });
}

const file = async (request, path) => (await (await caches.open(CACHE)).match(path, { ignoreVary: true })) || fetch(request);

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || !inApp(url)) return;
  if (e.request.mode === 'navigate') e.respondWith(page(e.request));
  else if (FILES.includes(url.pathname)) e.respondWith(file(e.request, url.pathname));
});

// Phones take the permission away from an app that gets a message and shows nothing: an unreadable one shows a plain text.
self.addEventListener('push', (e) => {
  let m = null;
  try { m = e.data.json(); } catch { /* empty, or not ours to read */ }
  const { title, body, tag, url } = m?.title ? m : { title: 'Tech Support', body: 'Your schedule changed. Tap to open.' };
  e.waitUntil(Promise.all([
    self.registration.showNotification(title, {
      body, tag, data: { url },
      renotify: !!tag, // a newer message about the same ticket takes the older one's place, and still makes a sound
      icon: '/fse/icons/icon-192.png',
      badge: '/fse/icons/badge-96.png',
    }),
    appWindows().then((open) => open.forEach((w) => w.postMessage({ type: 'fse-push' }))),
  ]));
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const url = ownAddress(e.notification.data?.url);
  e.waitUntil((async () => {
    const [open] = await appWindows();
    if (open) {
      open.postMessage({ type: 'fse-open', url: url.pathname });
      await open.focus().catch(() => {});
      return;
    }
    url.searchParams.set('app', '1'); // the portal then opens the app also when the session ended
    await clients.openWindow(url.href);
  })());
});
