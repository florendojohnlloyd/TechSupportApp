// Self-check: what an FSE filled in on a job comes back after a reload, what the portal has not taken yet is sent,
// and old copies leave the phone but never recent work. Made-up data only. Run: node scripts/check-reports.mjs
import assert from 'node:assert/strict';
const { withReport, trimReport, checklistParts, startFields, backupPartsOf, oldDone, changedReport, unsentOf, afterSend, staleReportIds, netsuiteReportText, feeLabel, hasFee, serviceText, portalStatusFor, newTicketStatus } = await import('../src/utils/reports.js');
const { priceTotals, usedPartsOf, pricesOutdated, pricingOf } = await import('../src/utils/pricing.js');

// The portal's job with the phone's details on top; keptAt and unsent stay out of the ticket.
const job = { id: '7', status: 'CLOSED', history: [] };
const kept = { serviceFindings: 'Replaced roller', serviceFee: '500', history: [{ note: 'Done' }], keptAt: 1, unsent: ['serviceFee'] };
assert.deepEqual(withReport(job, kept), { id: '7', status: 'CLOSED', serviceFindings: 'Replaced roller', serviceFee: '500', history: [{ note: 'Done' }] });
assert.equal(withReport(job, undefined), job);

// The portal's own report wins (a companion changed it since), except what it cannot have: unsent, refused, missing there,
// or changed / sent since the list was asked for. The notes of both are joined, each once, oldest first.
const note = (at, by) => ({ at, by, status: 'ONSITE', note: 'x' });
const theirs = { diagnosticDone: 'theirs', serviceFindings: 'theirs', serviceFee: '1', history: [note('1', 'A'), note('3', 'B')] };
const loaded = { id: '7', ...theirs, job: { service_report: theirs } };
const mine = { diagnosticDone: 'mine', serviceFindings: 'mine', serviceFee: '2', arrivalNote: 'mine', history: [note('1', 'A'), note('2', 'A')], unsent: ['serviceFindings'], refused: ['serviceFee'] };
const seen = withReport(loaded, mine, mine);
assert.deepEqual([seen.diagnosticDone, seen.serviceFindings, seen.serviceFee, seen.arrivalNote], ['theirs', 'mine', '2', 'mine']);
assert.deepEqual(seen.history.map(h => h.at + h.by), ['1A', '2A', '3B']);
const allSent = { ...mine, unsent: [], refused: [] };
assert.equal(withReport(loaded, allSent, mine).serviceFindings, 'mine');                                 // sent while the list was loading
assert.equal(withReport(loaded, allSent, { ...allSent, diagnosticDone: 'older' }).diagnosticDone, 'mine'); // changed and sent meanwhile
assert.equal(withReport(loaded, allSent).diagnosticDone, 'mine');                                        // the list kept on the phone
// Requests are joined by id: the companion's stay, one not sent yet shows as it is here, a sent one as the portal has it.
const reqs = (r, ...ids) => withReport({ id: '7', partsRequests: [{ id: 'pb', v: 'portal' }], job: { service_report: { partsRequests: [{ id: 'pb', v: 'portal' }] } } },
  { partsRequests: ids.map(id => ({ id, v: 'phone' })), ...r }, { partsRequests: ids.map(id => ({ id, v: 'phone' })), unsent: [] }).partsRequests.map(x => x.id + ':' + x.v);
assert.deepEqual(reqs({ unsent: [] }, 'pb', 'pa'), ['pb:portal', 'pa:phone']);
assert.deepEqual(reqs({ unsent: ['partsRequests'] }, 'pb', 'pa'), ['pb:phone', 'pa:phone']);
// Back-up parts are joined by code; of two versions the later tick stays, also over an older copy that is not sent yet.
const backup = (phone, portal) => withReport({ id: '7', backupParts: portal, job: { service_report: { backupParts: portal } } },
  { backupParts: phone, unsent: ['backupParts'] }, {}).backupParts.map(p => p.code + (p.usedOnSite ? '+' : ''));
assert.deepEqual(backup([], [{ code: 'R1' }, { code: 'R2' }]), ['R1', 'R2']);
assert.deepEqual(backup([{ code: 'R1' }, { code: 'R9' }], [{ code: 'R1', usedOnSite: true, changedAt: '2026-12-26T05:00:00Z' }]), ['R1+', 'R9']);
assert.deepEqual(backup([{ code: 'R1', changedAt: '2026-12-26T06:00:00Z' }], [{ code: 'R1', usedOnSite: true, changedAt: '2026-12-26T05:00:00Z' }]), ['R1']);
// Two phones tick different parts of one request: both stay.
const twoTicks = withReport({ id: '7', partsRequests: [{ id: 'r', parts: [{ code: 'P1', usedOnSite: true, changedAt: '1' }, { code: 'P2' }] }], job: { service_report: { partsRequests: [] } } },
  { partsRequests: [{ id: 'r', parts: [{ code: 'P1' }, { code: 'P2', usedOnSite: true, changedAt: '2' }] }], unsent: ['partsRequests'] }, {}).partsRequests[0].parts;
assert.deepEqual(twoTicks.map(p => !!p.usedOnSite), [true, true]);
// A checklist done again: my part not picked now goes, the companion's stays, an earlier visit's tick and quantity do not come back.
const at = (hour, ms = 0) => new Date(Date.UTC(2027, 0, 1, hour) + ms).toISOString();
const again = (had, ...picked) => backupPartsOf({ backupParts: backupAll(checklistParts({ backupParts: had }, picked, 'Juan', at(9)), had) })
  .map(p => p.code + (p.qty || '') + (p.usedOnSite ? '+' : ''));
const backupAll = (phone, portal) => withReport({ id: '7', backupParts: portal, job: { service_report: { backupParts: portal } } },
  { backupParts: phone, unsent: ['backupParts'] }, {}).backupParts;
assert.deepEqual(again([{ code: 'F', by: 'Juan' }, { code: 'C', by: 'Pedro' }], { name: 'R', qty: 1 }).sort(), ['C', 'R1']);
assert.deepEqual(again([{ code: 'F', qty: 1, by: 'Juan', usedOnSite: true, changedAt: at(5) }, { code: 'C', by: 'Pedro', usedOnSite: true, changedAt: at(5) }, { code: 'D', by: 'Pedro', usedOnSite: true }], { name: 'F', qty: 3 }).sort(), ['C', 'D', 'F3']);
assert.deepEqual(again([{ code: 'F', qty: 1, by: 'Juan', off: true, changedAt: at(5) }], { name: 'F', qty: 2 }), ['F2']);
assert.deepEqual(again([]), []);
// Picked again from a list loaded before the companion ticked it: the tick stays.
const unseen = checklistParts({ backupParts: [{ code: 'F', by: 'Pedro' }] }, [{ name: 'F', qty: 1 }], 'Juan', at(9));
assert.equal(backupAll(unseen, [{ code: 'F', by: 'Pedro', usedOnSite: true, changedAt: at(5) }])[0].usedOnSite, true);
// A checklist or a Start from an older list, sent after the companion ticked the part again on the new visit: that tick stays.
const earlier = { closedAt: 'c', backupParts: [{ code: 'F', by: 'Pedro', usedOnSite: true, changedAt: at(1) }] }, newTick = [{ ...earlier.backupParts[0], changedAt: at(8) }];
for (const phone of [checklistParts(earlier, [], 'Juan', at(9)), startFields(earlier).backupParts]) {
  assert.deepEqual([backupAll(phone, newTick)[0].usedOnSite, backupAll(phone, earlier.backupParts)[0].usedOnSite], [true, false]);
}
// A new visit on the same ticket: the earlier one's times and signature go. Was it finished, then its parts are no longer used
// ones: the client signed for those. Left Pending, they still count.
const ticked = { arrivalAt: 'a', ongoingAt: 'b', serviceFindings: 'Roller', backupParts: [{ code: 'F', usedOnSite: true, changedAt: at(5) }, { code: 'G' }],
  partsRequests: [{ id: 'r', parts: [{ code: 'P', usedOnSite: true, changedAt: at(5) }, { code: 'Q', off: true }] }, { id: 'old' }] };
assert.deepEqual(startFields(ticked), { arrivalAt: null, ongoingAt: null });
assert.deepEqual(startFields({ ...ticked, closedAt: 'c', closedBy: 'Juan', esignToken: 't' }), { arrivalAt: null, ongoingAt: null, closedAt: null, closedBy: null, esignToken: null,
  backupParts: [{ code: 'F', usedOnSite: false, changedAt: at(5, 1) }, { code: 'G' }],
  partsRequests: [{ id: 'r', parts: [{ code: 'P', usedOnSite: false, changedAt: at(5, 1) }, { code: 'Q', off: true }] }, { id: 'old' }] });
assert.deepEqual(startFields({ status: 'ASSIGNED_FSE', history: [] }), {});
// After a load only what the portal does not have stays on the phone, so a start without signal shows the kept list's newer report.
assert.deepEqual(Object.keys(trimReport(mine, theirs, mine)).sort(), ['arrivalNote', 'history', 'refused', 'serviceFee', 'serviceFindings', 'unsent']);
const done = { ...allSent, history: theirs.history, keptAt: 1 };
delete done.arrivalNote;
assert.equal(trimReport(done, theirs, done), null);
assert.equal(trimReport(done, null, done), done);                       // the portal sent no report: everything stays
assert.ok(trimReport(done, theirs, undefined).diagnosticDone);          // written while the list was loading: stays
// Not on the job: stays unsent (the caller sets notOn); a save that is taken clears it.
assert.equal('notOn' in afterSend({ serviceFee: '5', unsent: ['serviceFee'], notOn: 'retry' }, { serviceFee: '5' }), false);
// Refused for good: not sent again, but still the person's to see until a newer value is taken.
const no = afterSend(changedReport(undefined, { serviceFee: '5' }, 1), { serviceFee: '5' }, true);
assert.deepEqual([no.refused, unsentOf(no)], [['serviceFee'], null]);
assert.deepEqual(afterSend(changedReport(no, { serviceFee: '6' }, 2), { serviceFee: '6' }).refused, []);

// A Done from before 2026-12-22 stayed Ongoing on the portal: it still reads as done. After it, Ongoing Repair is open work.
const ongoing = { id: '8', status: 'ONSITE', portalStatus: 'ongoing', history: [] };
const old = withReport(ongoing, { closedBy: 'Tech', closedAt: '2026-12-19T03:00:00.000Z', keptAt: 1 });
assert.deepEqual([old.status, old.portalStatus], ['CLOSED', 'success']);
assert.equal(withReport(ongoing, { closedBy: 'Tech', closedAt: '2026-12-24T03:00:00.000Z' }).status, 'ONSITE');
assert.equal(withReport(ongoing, { arrivalAt: 'a' }).status, 'ONSITE');
assert.equal(oldDone(undefined), undefined);

// A change marks its fields unsent; only those go to the portal.
let r = changedReport(undefined, { arrivalAt: 'a', serviceFee: '500' }, 5);
r = changedReport(r, { serviceFindings: 'Roller' }, 6);
assert.deepEqual(r.unsent, ['arrivalAt', 'serviceFee', 'serviceFindings']);
assert.equal(r.keptAt, 6);
// The app open twice without signal: each copy saves its own list, and both entries wait for the portal. A tick taken off stays off.
const two = changedReport(changedReport(undefined, { partsRequests: [{ id: 'a' }], history: [note('1', 'A')] }, 1), { partsRequests: [{ id: 'b' }], history: [note('2', 'A')] }, 2);
assert.deepEqual([two.partsRequests.map(x => x.id), two.history.map(h => h.at)], [['a', 'b'], ['1', '2']]);
const off = changedReport({ backupParts: [{ code: 'F', usedOnSite: true, changedAt: '5' }] }, { backupParts: [{ code: 'F', usedOnSite: false, changedAt: '6' }] });
assert.deepEqual(off.backupParts, [{ code: 'F', usedOnSite: false, changedAt: '6' }]);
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
assert.deepEqual(netsuiteReportText({ serviceFindings: 'x', arrivalAt: '2026-12-22T01:10:00Z', arrivalNote: 'Met Juan' }).split('\n').slice(2).map(l => l.split(':')[0]), ['Arrived', 'SR 2']);
assert.ok(!/SR 2/.test(netsuiteReportText({ serviceFindings: 'x', arrivalNote: '' })));
assert.equal(hasFee({}), false);
assert.equal(hasFee({ feeType: 'warranty' }), true);
assert.equal(hasFee({ feeType: 'fee', serviceFee: '0' }), false);

// The final price check (SR 2, 2026-12-26): the same numbers as the portal's tests/scheduler-service-report.test.mjs.
const p = (vat, service, ...l) => priceTotals({ vat, service, lines: l.map(([qty, price]) => ({ name: 'x', qty, price })) });
assert.deepEqual(p('in', 500, [1, 5100]), { net: 5000, vat: 600, total: 5600 });
assert.deepEqual(p('ex', 500, [1, 4500]), { net: 5000, vat: 600, total: 5600 });
assert.deepEqual(p('in', 0, [3, 33.33]), { net: 89.28, vat: 10.71, total: 99.99 });
assert.deepEqual(p('ex', 0.1, [1, 0.2]), { net: 0.3, vat: 0.04, total: 0.34 });
const used = {
  backupParts: [{ name: 'Belt', qty: 1, usedOnSite: true }, { name: 'Fuse', qty: 1 }, { name: 'Gear', qty: 2, usedOnSite: true, off: true }],
  partsRequests: [{ parts: [{ name: 'Belt', qty: 2, usedOnSite: true }] }],
};
assert.deepEqual(usedPartsOf(used), [{ name: 'Belt', qty: 3 }]);
const pricing = { clientPrice: 'special', vat: 'in', lines: [{ name: 'Belt', qty: 3, price: 100 }], service: 820 };
assert.equal(pricesOutdated({ ...used, pricing }), false);
assert.equal(pricesOutdated({ backupParts: used.backupParts, pricing }), true);   // a part unticked after the check
assert.equal(pricesOutdated(used), false);
assert.match(netsuiteReportText({ serviceFindings: 'x', pricing }), /Total: ₱1,120\.00 \(12% VAT included: ₱120\.00\)/);
// The service charge beside that total is the checked one, never the arrival's: they must add up.
const charge = (service, t) => serviceText({ serviceFee: '500', feeType: 'fee', ...t, ...(service != null && { pricing: { ...pricing, service } }) });
assert.deepEqual([charge(800), charge(0), charge(null), charge(0, { feeType: 'warranty' }), charge(800, { feeType: 'warranty' })],
  ['₱800.00', '', '₱500.00', 'Warranty', '₱800.00']);
assert.match(netsuiteReportText({ serviceFee: '500', feeType: 'fee', pricing }), /Service fee: ₱820\.00\n/);
// A second visit: the check from before this arrival no longer counts, so the new charge shows.
const visit2 = { serviceFee: '800', feeType: 'fee', arrivalAt: '2026-12-27T01:00:00.000Z', pricing: { ...pricing, at: '2026-12-26T01:00:00.000Z' } };
assert.deepEqual([pricingOf(visit2), pricesOutdated(visit2), serviceText(visit2)], [null, false, '₱800.00']);
assert.equal(pricingOf({ ...visit2, arrivalAt: '2026-12-25T01:00:00.000Z' }).service, 820);

// Each step's status (owner's list, 2026-12-22).
const visit = { jobType: 'onsite', serviceType: 'onsite' };
assert.equal(portalStatusFor('ONSITE', visit, 'fse'), 'toclient');                                      // Start Onsite
assert.equal(portalStatusFor('ONSITE', { ...visit, ongoingAt: 'a' }, 'fse'), 'toclient');               // Ongoing
assert.equal(portalStatusFor('ONSITE', { ...visit, ongoingAt: 'a', arrivalAt: 'b' }, 'fse'), 'ongoing'); // On Arrival
assert.equal(portalStatusFor('ONSITE', { ...visit, arrivalAt: null }, 'fse'), 'toclient');               // a second visit starts over
assert.equal(portalStatusFor('SERVICE_PENDING', visit, 'fse'), 'pending');
assert.equal(portalStatusFor('SERVICE_PENDING', { jobType: 'hotline' }, 'support'), 'fail');            // needs a visit
assert.equal(portalStatusFor(undefined, visit, 'fse'), undefined);                                      // a note, parts…
for (const [jobType, byPhone, onsite, none, fresh] of [
  ['hotline', 'l1done', 'success', 'l1done', 'support'], ['remote', 'l2done', 'success', 'l2done', 'support'],
  ['installation', 'l1done', 'success', 'success', 'scheduled'], ['onsite', 'l1done', 'success', 'success', 'scheduled'],
]) {
  assert.equal(portalStatusFor('CLOSED', { jobType, serviceType: 'phone_support' }, 'fse'), byPhone, `${jobType} by phone`);
  assert.equal(portalStatusFor('CLOSED', { jobType, serviceType: 'onsite' }, 'fse'), onsite, `${jobType} onsite`);
  assert.equal(portalStatusFor('CLOSED', { jobType }, 'support'), none, `${jobType} with no service type`);
  assert.equal(newTicketStatus(jobType), fresh);
}
console.log('reports ok');
