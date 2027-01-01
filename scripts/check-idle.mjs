// Self-check: the web build's copy of the portal's idle rule, and how long a call waits for its answer (src/utils/portal.js).
// Run: node scripts/check-idle.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

registerHooks({ resolve: (spec, ctx, next) => next(/^\.{1,2}\/(?:[^/]*\/)*[^./]+$/.test(spec) ? `${spec}.js` : spec, ctx) });

// A browser page served by the portal: document, localStorage, the page's own address, and fetch.
const store = new Map();
globalThis.localStorage = { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) };
globalThis.document = { cookie: '' };
globalThis.window = { location: { origin: 'https://portal.test' } };
process.env.EXPO_PUBLIC_PORTAL_URL = 'same-origin';
const calls = [];
const answer = (status, body = { ok: true }) => ({ ok: status < 400, status, json: async () => (typeof body === 'string' ? JSON.parse(body) : body) });
let portal = () => answer(200);   // what the portal does with a call
globalThis.fetch = async (url, opts) => { calls.push(`${opts.method} ${url}`); return portal(url, opts); };

const { PORTAL_URL, OWN_DEVICE, idleTooLong, stampActivity, endIfIdle, idleSoon, portalFetch, setIdleMs, setSessionEndedHandler } = await import('../src/utils/portal.js');
let ended = 0;
setSessionEndedHandler(() => { ended++; });
const MIN = 60 * 1000;

assert.equal(PORTAL_URL, 'https://portal.test', 'the web build calls its own address');
assert.equal(OWN_DEVICE, false, 'a browser tab keeps nothing');
assert.equal(idleTooLong(), false, 'no stamp yet: not idle');

// Signing in stamps now, even over a stamp left from yesterday.
store.set('esprint_last_activity', String(Date.now() - 24 * 60 * MIN));
await portalFetch('/api/auth/login', { method: 'POST', body: {} });
assert.ok(Date.now() - Number(store.get('esprint_last_activity')) < 1000, 'sign-in stamps now');
assert.equal(await endIfIdle(), false);

// 59 minutes without input: still signed in, and calls go through.
store.set('esprint_last_activity', String(Date.now() - 59 * MIN));
calls.length = 0;
await portalFetch('/api/scheduler/team');
assert.ok(calls.includes('GET https://portal.test/api/scheduler/team'));

// The last minute: the warning shows (no blocking dialog); input before 60 restamps and clears it.
store.set('esprint_last_activity', String(Date.now() - 58.9 * MIN));
assert.equal(idleSoon(), false, 'no warning before the last minute');
store.set('esprint_last_activity', String(Date.now() - 59.5 * MIN));
assert.equal(idleSoon(), true, 'warning in the last minute');
stampActivity(true); // forced: the test's earlier stamps are inside the 10 s throttle
assert.equal(idleSoon(), false, 'input clears it');
store.set('esprint_last_activity', String(Date.now() - 60.5 * MIN));
assert.equal(idleSoon(), false, 'past 60 it is the sign-out, not the warning');
assert.equal(ended, 0);

// 61 minutes: input does not revive it, and the next call ends the session instead of being made.
store.set('esprint_last_activity', String(Date.now() - 61 * MIN));
stampActivity();
assert.equal(idleTooLong(), true, 'an expired stamp is not revived by input');
calls.length = 0;
await assert.rejects(portalFetch('/api/scheduler/team'), e => e.sessionEnded === true);
assert.deepEqual(calls, ['POST https://portal.test/api/auth/logout'], 'signs out, never makes the call');
assert.equal(ended, 1);
assert.equal(store.has('esprint_last_activity'), false, 'the stamp is cleared, as the portal does');
assert.equal(await endIfIdle(), false, 'and only once');

// 12 hours for who works in the field (me.idleMs); 60 minutes again when the portal does not say.
const realNow = Date.now;
let later = 0;
Date.now = () => realNow() + later;
const stamped = (ms) => store.set('esprint_last_activity', String(Date.now() - ms));
setIdleMs(12 * 60 * MIN);
stamped(11 * 60 * MIN);
assert.equal(idleTooLong(), false);
stamped(12 * 60 * MIN);
assert.equal(idleTooLong(), true);
setIdleMs(undefined);
stamped(61 * MIN);
assert.equal(idleTooLong(), true);
// Before it is known who this is, the portal decides: the app ends nothing, and a touch does not make an old session new.
setIdleMs(Infinity);
later += MIN;
stampActivity();
assert.deepEqual([idleTooLong(), idleSoon()], [false, false]);
setIdleMs(undefined);
assert.equal(idleTooLong(), true);

// Without signal the sign-out waits: nobody is signed out, no call is made with the old session, input does not revive it.
later += MIN;
portal = () => { throw new TypeError('Failed to fetch'); };
calls.length = 0;
await assert.rejects(portalFetch('/api/scheduler/my-jobs'), e => e.offline === true && !e.sessionEnded);
stampActivity();
assert.equal(idleTooLong(), true);
await assert.rejects(portalFetch('/api/scheduler/my-jobs'), e => e.offline === true);
assert.deepEqual(calls, ['POST https://portal.test/api/auth/logout'], 'tried once in 15 seconds');
assert.equal(ended, 1);
// The host's error page is not the portal's answer: the session is still there.
later += 16 * 1000;
portal = () => answer(502, '<html>Bad gateway</html>');
assert.equal(await endIfIdle(), false);
assert.equal(ended, 1);
// The signal is back: now it ends.
later += 16 * 1000;
portal = () => answer(200);
assert.equal(await endIfIdle(), true);
assert.equal(ended, 2);
assert.equal(store.has('esprint_last_activity'), false);

// The session is renewed once the last renewal is over 5 minutes old, and only once for calls made together.
await portalFetch('/api/auth/login', { method: 'POST', body: {} });
const renewals = async (...paths) => { calls.length = 0; await Promise.all(paths.map(p => portalFetch(p))); return calls.filter(c => c.endsWith('/refresh')).length; };
later += 4 * MIN;
assert.equal(await renewals('/api/a'), 0);
later += 2 * MIN;
assert.equal(await renewals('/api/a', '/api/b'), 1);
assert.equal(await renewals('/api/a'), 0);

// How long a call waits: 25 seconds for the list and a step; 90 for signing in (a sleeping portal takes a minute), for what
// the portal waits for itself, and for changes that are not sent again by themselves.
const timers = [], realTimeout = setTimeout;
globalThis.setTimeout = (f, ms, ...x) => { timers.push(ms); return realTimeout(f, ms, ...x); };
const waits = async (...names) => { const s = []; for (const [path, method] of names) { await portalFetch(path, { method }); s.push(timers.at(-1) / 1000); } return s; };
const api = '/api/scheduler';
assert.deepEqual(await waits([`${api}/my-jobs`], [`${api}/my-jobs`, 'PATCH'], [`${api}/team`]), [25, 25, 25]);
assert.deepEqual(await waits(['/api/auth/login', 'POST'], [`${api}/team?me=1`], [`${api}/team?q=abc`], [`${api}/netsuite-cases?status=1`],
  [`${api}/service-report?job_id=1`], [`${api}/team`, 'POST'], [`${api}/sign-requests`, 'POST']), Array(7).fill(90));
globalThis.setTimeout = realTimeout;

// No answer in time counts as no signal; so does an answer that breaks off.
portal = () => new Promise(() => {});
await assert.rejects(portalFetch('/api/a', { limit: 20 }), e => e.offline === true && /in time/.test(e.message));
portal = () => ({ ok: true, status: 200, json: async () => { throw new TypeError('network error'); } });
await assert.rejects(portalFetch('/api/a'), e => e.offline === true);
// A refusal in the portal's own words, and a page that is not the portal's: it says so, and never signs anybody out.
portal = () => answer(409, { error: 'Already done by Juan.' });
await assert.rejects(portalFetch('/api/a'), e => e.status === 409 && e.message === 'Already done by Juan.' && e.data.error === e.message);
for (const status of [200, 401, 403, 502]) {
  portal = () => answer(status, '<html></html>');
  await assert.rejects(portalFetch('/api/a'), e => e.status === status && !e.data.error && !e.offline && !e.sessionEnded && /not answering/.test(e.message));
}
assert.equal(ended, 2);
portal = () => answer(401, { error: 'Unauthorized' });
await assert.rejects(portalFetch('/api/a'), e => e.sessionEnded === true);
assert.equal(ended, 3);

console.log('idle rule: all checks passed');
