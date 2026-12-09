// Self-check: the web Scheduler's Pending with "Why pending" and "Next visit date" (portal #159), as the app mirrors it.
// Run: node scripts/check-pending-visit.mjs
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

process.env.EXPO_PUBLIC_PORTAL_URL = 'https://portal.test';
// The app imports './portal' without ".js", as Metro allows; Node needs the extension.
registerHooks({ resolve: (spec, ctx, next) => next(/^\.{1,2}\/(?:[^/]*\/)*[^./]+$/.test(spec) ? `${spec}.js` : spec, ctx) });
const { ticketFromJob, visitDateOf } = await import('../src/utils/portal.js');
const { daysOf, dayLoad, isoDay } = await import('../src/utils/ticketUtils.js');

const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return isoDay(d); };
const job = (o) => ({ id: 'j1', date: day(-5), status: 'pending', type: 'onsite', staff_id: 's1', ...o });

// Pending with a reason reads Pending, with the reason, the note and the visit day.
const waiting = ticketFromJob(job({ pending_reason: 'parts', status_note: 'Fuser ordered', next_visit_date: day(3) }));
assert.equal(waiting.status, 'SERVICE_PENDING');
assert.match(waiting.pendingReason, /^Waiting for parts: Fuser ordered · Next visit /);
// While it waits: on its own day and its visit day, not carried over to today.
assert.deepEqual(daysOf(waiting), [day(-5), day(3)]);
// On the visit day: shown that day, once.
assert.deepEqual(daysOf(ticketFromJob(job({ pending_reason: 'parts', next_visit_date: day(0) }))), [day(-5), day(0)]);
// After it and still Pending: carried over to today again.
assert.deepEqual(daysOf(ticketFromJob(job({ pending_reason: 'parts', next_visit_date: day(-2) }))), [day(-5), day(-2), day(0)]);
// Pending without a reason: Assigned to FSE, carried over as before.
const plain = ticketFromJob(job({}));
assert.equal(plain.status, 'ASSIGNED_FSE');
assert.deepEqual(daysOf(plain), [day(-5), day(0)]);
// No visit day for a date not after the ticket's day, another status, or a leave.
assert.equal(visitDateOf(job({ next_visit_date: day(-5) })), '');
assert.equal(visitDateOf(job({ status: 'ongoing', next_visit_date: day(3) })), '');
assert.equal(visitDateOf(job({ type: 'leave', next_visit_date: day(3) })), '');
// Proceed to Onsite still reads Pending with its note as the reason.
assert.equal(ticketFromJob(job({ status: 'fail', status_note: 'Needs a visit' })).pendingReason, 'Needs a visit');
// The visit day is work that day in the employee picker.
assert.equal(dayLoad([job({ pending_reason: 'parts', next_visit_date: day(3) })], 's1', day(3)).free, false);
console.log('pending-visit checks pass');
