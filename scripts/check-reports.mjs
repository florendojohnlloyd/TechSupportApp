// Self-check: what an FSE filled in on a job comes back after a reload, what the portal has not taken yet is sent,
// and old copies leave the phone but never recent work. Made-up data only. Run: node scripts/check-reports.mjs
import assert from 'node:assert/strict';
const { withReport, changedReport, unsentOf, afterSend, staleReportIds } = await import('../src/utils/reports.js');

// The portal's job with the phone's details on top; keptAt and unsent stay out of the ticket.
const job = { id: '7', status: 'CLOSED', history: [] };
const kept = { serviceFindings: 'Replaced roller', serviceFee: '500', history: [{ note: 'Done' }], keptAt: 1, unsent: ['serviceFee'] };
assert.deepEqual(withReport(job, kept), { id: '7', status: 'CLOSED', serviceFindings: 'Replaced roller', serviceFee: '500', history: [{ note: 'Done' }] });
assert.equal(withReport(job, undefined), job);

// A change marks its fields unsent; only those go to the portal.
let r = changedReport(undefined, { arrivalAt: 'a', serviceFee: '500' }, 5);
r = changedReport(r, { serviceFindings: 'Roller' }, 6);
assert.deepEqual(r.unsent, ['arrivalAt', 'serviceFee', 'serviceFindings']);
assert.equal(r.keptAt, 6);
const sent = unsentOf(r);
assert.deepEqual(sent, { arrivalAt: 'a', serviceFee: '500', serviceFindings: 'Roller' });

// Sent while the fee changed again: the fee stays unsent, the rest is done.
const during = changedReport(r, { serviceFee: '700' }, 7);
assert.deepEqual(afterSend(during, sent).unsent, ['serviceFee']);
assert.equal(unsentOf(afterSend(r, sent)), null);
// A field added while sending (not in what was sent) stays unsent.
assert.deepEqual(afterSend(changedReport(r, { recommendation: 'Clean' }), sent).unsent, ['recommendation']);

// A copy kept before the portal took reports (no `unsent`) sends everything once.
assert.deepEqual(unsentOf({ serviceFindings: 'x', keptAt: 1 }), { serviceFindings: 'x' });
assert.equal(unsentOf(afterSend({ serviceFindings: 'x', keptAt: 1 }, { serviceFindings: 'x' })), null);

const day = 864e5, now = 100 * day;
const all = {
  7: { keptAt: now - 90 * day },  // still in the list: kept however old
  8: { keptAt: now - 46 * day },  // left the list, older than 45 days: dropped
  9: { keptAt: now - 2 * day },   // left the list (or the list came back short), recent: kept
  10: {},                         // no date: treated as old
};
assert.deepEqual(staleReportIds(all, ['7'], now), ['8', '10']);
assert.deepEqual(staleReportIds(all, [], now), ['7', '8', '10']);   // an empty list never drops recent work (9)
console.log('reports ok');
