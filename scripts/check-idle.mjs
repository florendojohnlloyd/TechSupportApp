// Self-check: the web build's copy of the portal's 60-minute idle rule (src/utils/portal.js).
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
globalThis.fetch = async (url, opts) => { calls.push(`${opts.method} ${url}`); return { ok: true, status: 200, json: async () => ({ ok: true }) }; };

const { PORTAL_URL, idleTooLong, stampActivity, endIfIdle, idleSoon, portalFetch, setSessionEndedHandler } = await import('../src/utils/portal.js');
let ended = 0;
setSessionEndedHandler(() => { ended++; });
const MIN = 60 * 1000;

assert.equal(PORTAL_URL, 'https://portal.test', 'the web build calls its own address');
assert.equal(idleTooLong(), false, 'no stamp yet: not idle');

// Signing in stamps now, even over a stamp left from yesterday.
store.set('esprint_last_activity', String(Date.now() - 24 * 60 * MIN));
await portalFetch('/api/auth/login', { method: 'POST', body: {} });
assert.ok(Date.now() - Number(store.get('esprint_last_activity')) < 1000, 'sign-in stamps now');
assert.equal(endIfIdle(), false);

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
assert.equal(endIfIdle(), false, 'and only once');

console.log('idle rule: all checks passed');
