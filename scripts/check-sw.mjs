// Self-check: the web app's service worker (web/sw.js) and the page's side of its notifications (src/utils/pwa.js), with
// stand-ins for the browser around them. Run: node scripts/check-sw.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { registerHooks } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const code = fs.readFileSync(path.join(ROOT, 'web', 'sw.js'), 'utf8')
  .replace("'__BUILD__'", "'new'").replace("'__PAGE__'", "'the kept page'").replace("['__FILES__']", "['/fse/app.js', '/fse/logo.png']");
const SITE = 'https://portal.test';

// One worker. net: what the network answers; stores: the caches by name; windows: the addresses open in the browser.
function start({ net = async () => new Response('from the portal'), stores = {}, windows = [], onLine = true } = {}) {
  const on = {}, did = [];
  const open = windows.map(url => ({ url: SITE + url, postMessage: m => did.push({ url, ...m }), focus: async () => { did.push(`focus ${url}`); } }));
  const self = {
    addEventListener: (type, fn) => { on[type] = fn; },
    skipWaiting: async () => { did.push('take over'); },
    registration: { showNotification: async (title, options) => { did.push({ title, ...options }); } },
  };
  const caches = {
    keys: async () => Object.keys(stores),
    delete: async (name) => delete stores[name],
    open: async (name) => ({
      // As the browser's: all of them, or none.
      addAll: async (files) => { const got = await Promise.all(files.map(f => net(f))); if (got.some(r => !r.ok)) throw new TypeError('a file is missing'); stores[name] = Object.fromEntries(files.map((f, i) => [f, got[i]])); },
      match: async (p) => stores[name]?.[p],
    }),
  };
  const clients = { matchAll: async () => open, claim: async () => { did.push('claim'); }, openWindow: async (url) => { did.push(`open ${url}`); } };
  const soon = (fn) => setTimeout(fn, 20); // the 4 seconds, shorter
  new Function('self', 'caches', 'clients', 'fetch', 'location', 'setTimeout', 'navigator', code)(self, caches, clients, net, { origin: SITE }, soon, { onLine });
  const fire = async (type, event = {}) => {
    let answer; const waits = [];
    on[type]({ ...event, waitUntil: p => waits.push(p), respondWith: p => { answer = p; } });
    await Promise.all(waits);
    return answer && await answer;
  };
  const ask = (url, more) => fire('fetch', { request: { method: 'GET', mode: 'cors', url: url.startsWith('http') ? url : SITE + url, ...more } });
  return { did, stores, fire, ask, page: (url = '/fse/job/42') => ask(url, { mode: 'navigate' }) };
}

// A new build: all its files or nothing, then it takes over, clears only the app's own older copies and tells the app's windows.
let w = start({ stores: { 'fse-old': {}, 'sales-crm-1': {} }, windows: ['/fse/job/42', '/scheduler'] });
await w.fire('install');
assert.deepEqual(Object.keys(w.stores['fse-new']), ['/fse/app.js', '/fse/logo.png']);
await w.fire('activate');
assert.deepEqual(Object.keys(w.stores), ['sales-crm-1', 'fse-new'], "another module's copies stay");
assert.deepEqual(w.did, ['take over', 'claim', { url: '/fse/job/42', type: 'fse-build', build: 'new' }]);
w = start({ net: async (f) => (f === '/fse/logo.png' ? new Response('', { status: 404 }) : new Response('x')) });
await assert.rejects(w.fire('install'));
assert.deepEqual(w.did, [], 'a file is missing: the version before stays');

// Opening a page: the portal's answer, also a redirect to its login; the kept page when it does not answer in time, or with an error.
const text = async (answer) => (await answer).text();
assert.equal(await text(start().page()), 'from the portal');
assert.equal(await text(start({ onLine: false }).page()), 'the kept page', 'airplane mode: at once');
const redirect = { type: 'opaqueredirect', status: 0 };
assert.equal(await start({ net: async () => redirect }).page(), redirect);
assert.equal((await start({ net: async () => new Response('', { status: 404 }) }).page()).status, 404);
for (const net of [async () => { throw new TypeError('no signal'); }, async () => new Response('Bad gateway', { status: 502 }), () => new Promise(() => {})]) {
  const answer = await start({ net }).page('/fse?app=1');
  assert.equal(await answer.text(), 'the kept page');
  assert.equal(answer.headers.get('content-type'), 'text/html; charset=utf-8');
}

// Files: the kept copy, else the network. Everything else is not this worker's: data, other modules, other sites, saves.
w = start({ net: async () => new Response('from the network'), stores: { 'fse-new': { '/fse/app.js': new Response('kept') } } });
assert.equal(await text(w.ask('/fse/app.js')), 'kept');
assert.equal(await text(w.ask('/fse/logo.png')), 'from the network');
for (const url of ['/api/scheduler/my-jobs', '/scheduler', '/fse/sw.js', '/fsee/app.js', 'https://other.test/fse/app.js']) assert.equal(await w.ask(url), undefined, url);
for (const url of ['/api/scheduler/team', '/fsee']) assert.equal(await w.ask(url, { mode: 'navigate' }), undefined, url);
assert.equal(await w.ask('/fse/app.js', { method: 'POST' }), undefined);

// A notification always shows, and the open app hears about it.
const push = async (json, windows) => { w = start({ windows }); await w.fire('push', { data: json && { json: () => JSON.parse(json) } }); return w.did; };
let [shown, told] = await push('{"title":"New schedule: Tue, Jan 5","body":"Client A","tag":"job-42","url":"/fse/job/42"}', ['/fse', '/dashboard']);
assert.deepEqual([shown.title, shown.body, shown.tag, shown.renotify, shown.data.url], ['New schedule: Tue, Jan 5', 'Client A', 'job-42', true, '/fse/job/42']);
assert.deepEqual(told, { url: '/fse', type: 'fse-push' });
for (const unreadable of [null, 'not json', '{}', 'null']) {
  [shown] = await push(unreadable);
  assert.deepEqual([shown.title, shown.body, shown.renotify], ['Tech Support', 'Your schedule changed. Tap to open.', false], String(unreadable));
}

// A tap: the open app opens the ticket, else a new window does. Never another site or another page of the portal.
const tap = async (url, windows) => { w = start({ windows }); await w.fire('notificationclick', { notification: { close: () => {}, data: { url } } }); return w.did; };
assert.deepEqual(await tap('/fse/job/42', ['/scheduler', '/fse/profile']), [{ url: '/fse/job/42', type: 'fse-open' }, 'focus /fse/profile']);
assert.deepEqual(await tap('/fse/job/42', ['/scheduler']), [`open ${SITE}/fse/job/42?app=1`]);
for (const url of ['https://evil.test/fse/job/42', '//evil.test/fse', '/control-center', 'http://', undefined]) assert.deepEqual(await tap(url), [`open ${SITE}/fse?app=1`], String(url));

// The publish script gives the phone one icon font: another icon set would show empty boxes without signal.
for (const file of fs.readdirSync(path.join(ROOT, 'src'), { recursive: true }).filter(f => f.endsWith('.js'))) {
  const sets = fs.readFileSync(path.join(ROOT, 'src', file), 'utf8').match(/import (.+) from '@expo\/vector-icons/)?.[1];
  assert.ok(!sets || sets === '{ Ionicons }', `src/${file} uses ${sets}: add its font to scripts/publish-web.mjs`);
}

// ── The page's side, as the installed app: the portal has this phone's subscription, and only for who is signed in ──
registerHooks({ resolve: (spec, ctx, next) => next(/^\.{1,2}\/(?:[^/]*\/)*[^./]+$/.test(spec) ? `${spec}.js` : spec, ctx) });
const turn = () => new Promise(r => setTimeout(r, 15)); // the calls of one step are done
const target = (more) => {
  const fns = {};
  return {
    ...more,
    addEventListener: (type, fn) => { (fns[type] ||= new Set()).add(fn); },
    removeEventListener: (type, fn) => fns[type]?.delete(fn),
    emit: (type, event) => { fns[type]?.forEach(fn => fn(event)); return turn(); },
  };
};
let asked = [], sub = null, during = null; // what was asked for; the subscription the phone has; what happens while it gets one
const pushManager = {
  getSubscription: async () => sub,
  subscribe: async ({ applicationServerKey: key }) => {
    asked.push('subscribe');
    if (during) { during(); await turn(); }
    const endpoint = `https://push.test/${key}`;
    sub = { endpoint, options: { applicationServerKey: Buffer.from(key, 'base64url') }, toJSON: () => ({ endpoint, keys: {} }), unsubscribe: async () => { sub = null; } };
    return sub;
  },
};
const registration = { pushManager, update: async () => {} };
const serviceWorker = target({ ready: Promise.resolve(registration), register: async () => registration, getRegistration: async () => registration });
Object.defineProperty(globalThis, 'navigator', { value: { standalone: true, userAgent: 'Android', serviceWorker } });
globalThis.Notification = { permission: 'default', requestPermission: async () => (Notification.permission = 'granted') };
globalThis.localStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
globalThis.document = target({ cookie: '', querySelector: () => ({ content: 'new' }) });
globalThis.window = target({ location: { origin: SITE }, navigator, Notification, PushManager: {} });
process.env.EXPO_PUBLIC_PORTAL_URL = 'same-origin';
const noSignal = async () => { throw new TypeError('no signal'); };
let answer = async () => ({ publicKey: 'AAAA' });
globalThis.fetch = async (url, { method, body }) => {
  if (url.endsWith('/push')) asked.push(body ? `${method} ${body}` : method);
  const data = await answer(method);
  return { ok: !data.error, status: data.error ? 403 : 200, json: async () => data };
};
const sent = () => { const all = asked; asked = []; return all; };
const saved = (key) => `POST {"subscription":{"endpoint":"https://push.test/${key}","keys":{}}}`;
const back = () => document.emit('visibilitychange'); // the app comes back to the front
const { startPwa, pushState, keepPush, turnOnPush, forgetPush, onOpen, updateReady } = await import('../src/utils/pwa.js');
startPwa();
let stop = keepPush();
await turn();
assert.deepEqual([pushState(), sent()], ['off', []], 'nobody is asked, and nothing is sent, before a tap');
await turnOnPush();
assert.deepEqual([pushState(), sent()], ['on', ['GET', 'subscribe', saved('AAAA').replace(/}$/, ',"test":true}')]]);
await back();
assert.deepEqual(sent(), [], 'the portal has it: not sent each time');
// Blocked in the phone's settings (that ends the subscription), then allowed there again.
Notification.permission = 'denied'; sub = null;
await back();
assert.deepEqual([pushState(), sent()], ['blocked', []]);
Notification.permission = 'granted';
await back();
assert.deepEqual([pushState(), sent()], ['on', ['GET', 'subscribe', saved('AAAA')]]);
// The next start: sent again, and with a new key of the portal subscribed again.
const startAgain = async () => { stop(); stop = keepPush(); await turn(); };
answer = async () => ({ publicKey: 'BBBB' });
await startAgain();
assert.deepEqual(sent(), ['GET', 'subscribe', saved('BBBB')]);
// Off: the phone has no subscription, or the portal refuses it. Without signal what the phone has stays on, and is sent once online.
const states = [];
for (const [fails, has] of [[noSignal, null], [async () => ({ error: 'No access.' }), sub], [noSignal, sub]]) {
  answer = fails; sub = has;
  await startAgain();
  states.push(pushState());
}
assert.deepEqual([states, sent()], [['off', 'off', 'on'], ['GET', 'GET', 'GET']]);
answer = async () => ({ publicKey: 'BBBB' });
await window.emit('online');
assert.deepEqual([pushState(), sent()], ['on', ['GET', saved('BBBB')]]);
// Signing out: the portal forgets this phone, and the phone its subscription; also without signal.
await forgetPush();
assert.deepEqual([sub, sent()], [null, ['DELETE {"endpoint":"https://push.test/BBBB"}']]);
await pushManager.subscribe({ applicationServerKey: 'BBBB' });
answer = noSignal;
await forgetPush();
assert.equal(sub, null);
// Signed out while it was subscribing: before the portal gave its key, then before the phone had its subscription.
sent();
answer = async () => { forgetPush(); return { publicKey: 'BBBB' }; };
await startAgain();
assert.deepEqual([sub, sent()], [null, ['GET']]);
answer = async () => ({ publicKey: 'BBBB' });
during = forgetPush;
await startAgain(); await turn();
assert.deepEqual([sub, sent()], [null, ['GET', 'subscribe']]);

// A notification tapped before the screens are there waits for them. A newer worker means an update, this page's own does not.
const message = (data) => serviceWorker.emit('message', { data });
await message({ type: 'fse-open', url: '/fse/job/42' });
let opened = '';
onOpen((url) => { opened = url; });
assert.equal(opened, '/fse/job/42');
await message({ type: 'fse-build', build: 'new' });
assert.equal(updateReady(), false);
await message({ type: 'fse-build', build: 'newer' });
assert.equal(updateReady(), true);
console.log('check-sw: ok');
