// Self-check: what an FSE filled in on a job comes back after a reload, what the portal has not taken yet is sent,
// and old copies leave the phone but never recent work. Made-up data only. Run: node scripts/check-reports.mjs
import assert from 'node:assert/strict';
const { withReport, doneAwaitingClose, changedReport, unsentOf, afterSend, staleReportIds, netsuiteReportText, feeLabel, hasFee, serviceStatusOf } = await import('../src/utils/reports.js');

// The portal's job with the phone's details on top; keptAt and unsent stay out of the ticket.
const job = { id: '7', status: 'CLOSED', history: [] };
const kept = { serviceFindings: 'Replaced roller', serviceFee: '500', history: [{ note: 'Done' }], keptAt: 1, unsent: ['serviceFee'] };
assert.deepEqual(withReport(job, kept), { id: '7', status: 'CLOSED', serviceFindings: 'Replaced roller', serviceFee: '500', history: [{ note: 'Done' }] });
assert.equal(withReport(job, undefined), job);

// The FSE's Done stays Ongoing on the portal (2026-12-19): with the Done report it reads as done, waiting for the close.
const ongoing = { id: '8', status: 'ONSITE', portalStatus: 'ongoing', history: [] };
assert.deepEqual(withReport(ongoing, { closedBy: 'Tech', serviceFindings: 'Roller', keptAt: 1 }),
  { ...ongoing, closedBy: 'Tech', serviceFindings: 'Roller', status: 'CLOSED', awaitingClose: true });
assert.equal(withReport(ongoing, { arrivalAt: 'a' }).status, 'ONSITE');               // arrived, not done yet
assert.equal(doneAwaitingClose({ ...ongoing, portalStatus: 'success', closedBy: 'Tech' }).awaitingClose, undefined); // closed by the SM: plain done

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
// The Done report for the NetSuite case: the filled-in lines only, used parts only, under the portal's limit.
const text = netsuiteReportText({
  productModel: 'Printer X1', serialNo: 'SN-1', diagnosticDone: 'Worn roller', serviceFindings: 'Replaced roller',
  serviceFee: '1500', backupParts: [{ name: 'Roller', qty: 1, usedOnSite: true }, { name: 'Belt', usedOnSite: false }],
  partsRequests: [{ parts: [{ name: 'Gear', usedOnSite: true }] }], closedAt: '2026-12-14T02:30:00Z',
});
const lines = text.split('\n');
assert.deepEqual(lines.slice(0, 6), [
  'Service report (FSE app, Done)', 'Machine: Printer X1 · Serial SN-1', 'Diagnostic: Worn roller',
  'Action done: Replaced roller', 'Parts used: Roller × 1, Gear', 'Service fee: ₱1,500.00',
]);
assert.match(lines[6], /^Done: .*2026/);
assert.equal(lines.length, 7);   // no Recommendation, no Arrived
assert.equal(feeLabel({ feeType: 'warranty', serviceFee: '500' }), 'Warranty');
// No fee entered: no fee line; Warranty and Free still show.
assert.ok(!/Service fee/.test(netsuiteReportText({ serviceFindings: 'x', serviceFee: 0 })));
assert.ok(!/Service fee/.test(netsuiteReportText({ serviceFindings: 'x' })));
assert.match(netsuiteReportText({ serviceFindings: 'x', feeType: 'no_fee' }), /Service fee: No Service Fee \(Free\)/);
assert.ok(netsuiteReportText({ serviceFindings: 'x'.repeat(9000) }).length <= 3900);
// The arrival note (it replaced the fee, 2026-12-22) comes after Arrived; no note, no line.
assert.deepEqual(netsuiteReportText({ serviceFindings: 'x', arrivalAt: '2026-12-22T01:10:00Z', arrivalNote: 'Met Juan' }).split('\n').slice(2).map(l => l.split(':')[0]), ['Arrived', 'Arrival note']);
assert.ok(!/Arrival note/.test(netsuiteReportText({ serviceFindings: 'x', arrivalNote: '' })));
assert.equal(hasFee({}), false);
assert.equal(hasFee({ feeType: 'warranty' }), true);
assert.equal(hasFee({ feeType: 'fee', serviceFee: '0' }), false);

// The case's Service Status on Done: Onsite is Service Done; by phone, a Remote job L2 Done, any other L1 Done.
for (const [jobType, byPhone, onsite, none] of [
  ['hotline', 'L1 Done', 'Service Done', 'L1 Done'], ['remote', 'L2 Done', 'Service Done', 'L2 Done'],
  ['installation', 'L1 Done', 'Service Done', 'Service Done'], ['onsite', 'L1 Done', 'Service Done', 'Service Done'],
  ['others', 'L1 Done', 'Service Done', 'Service Done'], [undefined, 'L1 Done', 'Service Done', 'Service Done'],
]) {
  assert.equal(serviceStatusOf({ jobType, serviceType: 'phone_support' }), byPhone, `${jobType} by phone`);
  assert.equal(serviceStatusOf({ jobType, serviceType: 'onsite' }), onsite, `${jobType} onsite`);
  assert.equal(serviceStatusOf({ jobType }), none, `${jobType} with no service type`);
}
console.log('reports ok');
