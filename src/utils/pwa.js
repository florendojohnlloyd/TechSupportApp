// Tech Support as an app on the phone (2027-01-01): the web copy the portal serves at /fse, put on the home screen.
// Its service worker (web/sw.js) opens it without signal and shows the portal's notifications; this is the page's side.
// Everything here does nothing in the APK, in the demo and in a browser without the feature. (No react-native import.)
import { INSTALLED, IS_WEB, PORTAL_URL, portalFetch } from './portal';
import { within } from './location';
import { isRefusal } from './saves';

const PUSH_API = '/api/scheduler/push';
const UA = IS_WEB ? navigator.userAgent : '';
export const IOS = /iPhone|iPad|iPod/.test(UA);
const ANDROID = /Android/.test(UA);
const WEB_APP = IS_WEB && !!PORTAL_URL && 'serviceWorker' in navigator;
/** Which build this page is (scripts/publish-web.mjs puts it in), for testers' reports; '' in the APK. */
export const BUILD = (IS_WEB && document.querySelector?.('meta[name="fse-build"]')?.content) || '';

const follow = (set) => (fn) => { set.add(fn); return () => { set.delete(fn); }; };
const tell = (set) => set.forEach(fn => fn());
const changes = new Set(), pushes = new Set();
/** Calls fn() when installState, pushState or updateReady below may have changed. Returns how to stop. */
export const onPwaChange = follow(changes);
/** Calls fn() when a notification arrives while the app is open. Returns how to stop. */
export const onPush = follow(pushes);

let opener = null, wanted = '';
/** fn(address) when a notification was tapped, also one tapped before this was called. Returns how to stop. */
export function onOpen(fn) {
  opener = fn;
  if (wanted) { fn(wanted); wanted = ''; }
  return () => { opener = null; };
}

let registration = null, question = null, installed = false, update = false;

/** Once, when the app starts. */
export function startPwa() {
  if (!WEB_APP) return;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); question = e; tell(changes); });
  window.addEventListener('appinstalled', () => { installed = true; tell(changes); });
  // A laptop's or iPhone's browser tab stays a plain web page. Android's gets the worker before it is installed: some
  // browsers only offer Install then, and the installed app shares what that browser keeps (an iPhone's does not).
  if (!INSTALLED && !ANDROID) return;
  if (INSTALLED) {
    document.cookie = 'fse_app=1; path=/fse; max-age=31536000; SameSite=Lax'; // the portal then opens it signed out too
    navigator.storage?.persist?.().catch(() => {});
  }
  navigator.serviceWorker.addEventListener('message', ({ data }) => {
    if (data?.type === 'fse-push') tell(pushes);
    if (data?.type === 'fse-open') { if (opener) opener(data.url); else wanted = data.url; }
    // The worker of a newer version took over. The page on screen can already be that version: then there is nothing to do.
    if (data?.type === 'fse-build' && data.build !== BUILD) { update = true; tell(changes); }
  });
  navigator.serviceWorker.register('/fse/sw.js', { scope: '/fse' }).then((r) => { registration = r; }, () => {});
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    registration?.update().catch(() => {});
    tell(changes); // notifications may have been allowed or blocked in the phone's settings meanwhile
  });
}

/** A newer version took over while the app was open: a reload shows it. */
export const updateReady = () => update;

/** In a phone's browser, not installed yet: 'ask' (the browser can ask), 'ios', or 'menu' (only in the browser's menu); else ''. */
export const installState = () => {
  if (!WEB_APP || INSTALLED || installed || !(IOS || ANDROID)) return '';
  return question ? 'ask' : IOS ? 'ios' : 'menu';
};
/** The browser's own install question (installState 'ask'). */
export async function askInstall() {
  const asked = question;
  if (!asked) return;
  question = null; // it can be asked once; the browser sends a new one
  await asked.prompt();
  installed = (await asked.userChoice).outcome === 'accepted';
  tell(changes);
}

// ── Notifications ──
const CAN_PUSH = WEB_APP && INSTALLED && 'PushManager' in window && 'Notification' in window;
let subscribed = true;  // until looked at (subscribe)
let owed = false;       // the portal does not have this phone's subscription yet: sent again once there is signal
let signOuts = 0;

/** In the installed app: 'on', 'off', 'blocked' (in the phone's settings) or 'none' (this phone can't); else ''. */
export const pushState = () => {
  if (!WEB_APP || !INSTALLED) return '';
  if (!CAN_PUSH) return 'none';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && subscribed ? 'on' : 'off';
};

const base64url = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// Gives the portal this phone's subscription, for the person signed in now.
async function subscribe(test) {
  const before = signOuts;
  let sub = null; // what the phone has
  owed = true;
  try {
    const { pushManager } = await within(navigator.serviceWorker.ready, 30000);
    sub = await pushManager.getSubscription();
    const { publicKey } = await portalFetch(PUSH_API);
    // Another key (the portal's database was changed): its messages would be refused.
    const key = sub?.options?.applicationServerKey;
    if (key && base64url(key) !== publicKey) { await sub.unsubscribe(); sub = null; }
    if (before !== signOuts) return; // signed out meanwhile
    sub = sub || await pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
    if (before !== signOuts) { await sub.unsubscribe(); return; }
    const { endpoint, keys } = sub.toJSON();
    await portalFetch(PUSH_API, { method: 'POST', body: { subscription: { endpoint, keys }, ...(test && { test: true }) } });
    subscribed = true;
    owed = false;
  } catch (e) {
    // No signal, or the portal is down: notifications the phone has keep coming. Off when it has none, or the portal said no.
    subscribed = !!sub && !isRefusal(e);
    throw e;
  }
}

/** On a tap: asks the phone's permission, subscribes, and has the portal send a test message. Returns the permission
 *  ('granted', 'denied', or 'default' when the question was put away); throws when it could not be turned on. */
export async function turnOnPush() {
  try {
    const permission = await Notification.requestPermission(); // first: phones only ask on the tap itself
    if (permission === 'granted') await subscribe(true);
    return permission;
  } finally {
    tell(changes);
  }
}

/** While someone is signed in: notifications already allowed on this phone go to this person. Returns how to stop. */
export function keepPush() {
  if (!CAN_PUSH) return undefined;
  const send = () => {
    if (Notification.permission === 'granted') subscribe().catch(() => {}).finally(() => tell(changes));
  };
  // Back in the app, or online: again when the portal does not have it yet, or the phone has none (allowed only now, in its settings).
  const again = async () => {
    const sub = await registration?.pushManager.getSubscription().catch(() => null);
    if (!document.hidden && (owed || !sub)) send();
  };
  send();
  window.addEventListener('online', again);
  document.addEventListener('visibilitychange', again);
  return () => { window.removeEventListener('online', again); document.removeEventListener('visibilitychange', again); };
}

/** At sign-out, before /api/auth/logout (not when a session times out): no more notifications on this phone. Never throws. */
export async function forgetPush() {
  signOuts++;
  if (!WEB_APP) return;
  try {
    const sub = await (await navigator.serviceWorker.getRegistration('/fse'))?.pushManager?.getSubscription();
    if (!sub) return;
    await portalFetch(PUSH_API, { method: 'DELETE', body: { endpoint: sub.endpoint }, limit: 5000 }).catch(() => {});
    await sub.unsubscribe(); // also without signal: the portal's next message is then refused, and it forgets this phone
  } catch { /* nothing to forget */ }
}
