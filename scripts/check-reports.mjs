// Self-check: what an FSE filled in on a job comes back after a reload, and old copies leave the phone but never
// recent work. Made-up data only. Run: node scripts/check-reports.mjs
import assert from 'node:assert/strict';
const { withReport, staleReportIds } = await import('../src/utils/reports.js');

// The portal's job (status only) with the phone's details on top; keptAt stays out of the ticket.
const job = { id: 7, status: 'CLOSED', history: [] };
const kept = { serviceFindings: 'Replaced roller', serviceFee: '500', history: [{ note: 'Done' }], keptAt: 1 };
assert.deepEqual(withReport(job, kept), { id: 7, status: 'CLOSED', serviceFindings: 'Replaced roller', serviceFee: '500', history: [{ note: 'Done' }] });
assert.equal(withReport(job, undefined), job);

const day = 864e5, now = 100 * day;
const all = {
  7: { keptAt: now - 90 * day },  // still in the list: kept however old
  8: { keptAt: now - 46 * day },  // left the list, older than 45 days: dropped
  9: { keptAt: now - 2 * day },   // left the list (or the list came back short), recent: kept
  10: {},                         // no date: treated as old
};
assert.deepEqual(staleReportIds(all, [7], now), ['8', '10']);
assert.deepEqual(staleReportIds(all, [], now), ['7', '8', '10']);   // an empty list never drops recent work (9)
console.log('reports ok');
