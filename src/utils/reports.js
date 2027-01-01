// What is filled in on a job (findings, arrival note and signature, parts, the ticket's notes). The portal keeps it per job
// (/api/scheduler/my-jobs, `service_report`); the app also keeps a copy on the phone per person, put back on the job
// after every load, so nothing is lost offline or before the portal has it. `unsent` lists the fields the portal
// has not taken yet, `refused` the ones it will not take; `notOn` = it said the person is not on the job (true), or they
// are again ('retry'); `label` names the ticket in a message. Kept through sign-out and session end (else lost).

import { peso, pricingOf, totalText } from './pricing.js';

export const reportsKeyOf = (uid) => `@techsupport_reports:${uid}`;

const META = ['keptAt', 'unsent', 'refused', 'notOn', 'label'];
// What everyone on the ticket adds to: joined, not replaced (as the portal's joinReports).
const LISTS = ['history', 'partsRequests', 'budgetRequests', 'backupParts'];

/**
 * Until 2026-12-22 an FSE's Done stayed Ongoing on the portal until the case was closed. Those jobs (Ongoing with the
 * Done report) still read as done, so nobody does the visit again. Done now saves its own status (portalStatusFor), so
 * a job set back to Ongoing Repair after a newer Done is open again.
 */
export const oldDone = (t) => (t?.portalStatus === 'ongoing' && t.closedBy && t.closedAt < '2026-12-23' ? { ...t, status: 'CLOSED', portalStatus: 'success' } : t);

/** Both lists' entries, each once; the notes oldest first. Of two versions of one, the later `changedAt` (a part ticked as
 *  used) stays, else `b`'s; the parts of a request are joined the same way. */
const joinLists = (k, a, b) => {
  const byKey = new Map();
  for (const x of [...(a || []), ...(b || [])]) {
    const key = x.id ?? x.code ?? JSON.stringify([x.at, x.by, x.status, x.note, x.name]);
    const prev = byKey.get(key);
    const last = !prev || (x.changedAt || '') >= (prev.changedAt || '') ? x : prev;
    byKey.set(key, prev?.parts && x.parts ? { ...last, parts: joinLists('parts', prev.parts, x.parts) } : last);
  }
  const list = [...byKey.values()];
  return k === 'history' ? list.sort((x, y) => (x.at || '').localeCompare(y.at || '')) : list;
};

/** The back-up parts to show: without those taken off again (`off`, see checklistParts). */
export const backupPartsOf = (t) => (t.backupParts || []).filter(p => !p.off);

/**
 * Takes an earlier visit's tick off a part. Dated right after that tick: one that a companion made since then, on the new
 * visit, stays.
 */
const untick = (p) => (p.usedOnSite ? { ...p, usedOnSite: false, changedAt: new Date((Date.parse(p.changedAt) || 0) + 1).toISOString() } : p);

/**
 * The back-up parts a checklist saves. They are joined with everyone else's, so leaving one out does not remove it: one
 * this person (`by`) picked before and not now is marked `off`. The checklist comes before the visit, so a tick already
 * there is an earlier visit's, and is taken off. A companion's parts stay, and so does a tick this phone has not seen.
 */
export const checklistParts = (t, picked, by, now = new Date().toISOString()) => {
  const had = t.backupParts || [];
  return [
    ...picked.map(p => ({ code: p.name, name: p.name, qty: p.qty, by, ...(had.some(h => h.code === p.name && h.changedAt) && { changedAt: now }) })),
    ...had.filter(h => !picked.some(p => p.name === h.code))
      .map(h => (h.by === by ? { ...h, usedOnSite: false, off: true, changedAt: now } : untick(h))),
  ];
};

/**
 * What a Start Onsite changes besides the status. A new visit does its own steps: an earlier visit's times would skip them
 * (they stay in the history), and its signature is not this visit's: the client signs again. Was that visit finished, then
 * its parts are not ticked as used any more either: the client signed for those.
 */
export const startFields = (t) => ({
  ...Object.fromEntries(['ongoingAt', 'ongoingLocation', 'arrivalAt', 'arrivalLocation', 'closedBy', 'closedAt', 'closedLocation', 'esignToken', 'signatureUri', 'signedAt']
    .filter(k => t[k]).map(k => [k, null])),
  ...(t.closedAt && t.backupParts && { backupParts: t.backupParts.map(untick) }),
  ...(t.closedAt && t.partsRequests && { partsRequests: t.partsRequests.map(r => ({ ...r, ...(r.parts && { parts: r.parts.map(untick) }) })) }),
});

/**
 * Whether a kept field is newer than what the portal answered: not sent, refused, or changed or sent since the list was
 * asked for (`before` = the kept copy at that time; none = every field, for the list kept on the phone). The rest is the
 * portal's, which a companion or the person's other device may have changed since this phone sent it (2026-12-26).
 */
const newerHere = (r, before = {}) => {
  const waiting = new Set([r, before].flatMap(x => [...Object.keys(unsentOf(x) || {}), ...(x.refused || [])]));
  return (k) => waiting.has(k) || JSON.stringify(r[k]) !== JSON.stringify(before[k]);
};

/** The ticket with its kept details on top: those the portal's report does not have or that are newer here. */
export const withReport = (t, r, before) => {
  if (!r) return t;
  const portal = t.job?.service_report;
  const newer = newerHere(r, before);
  const details = {};
  for (const k of Object.keys(r).filter(x => !META.includes(x))) {
    const ours = !portal || !(k in portal) || newer(k);
    if (LISTS.includes(k)) details[k] = ours ? joinLists(k, t[k], r[k]) : joinLists(k, [...(t[k] || []), ...(r[k] || [])], t[k]);
    else if (ours) details[k] = r[k];
  }
  return oldDone({ ...t, ...details });
};

/**
 * The kept copy after a load, without what the portal's report has too (null = nothing left): the list kept on the phone
 * has it as well, and an older copy of it would cover a companion's newer one at the next start without signal.
 */
export const trimReport = (r, portal, before) => {
  if (!portal) return r;
  const newer = newerHere(r, before);
  const rest = Object.entries(r).filter(([k, v]) => META.includes(k) || !(k in portal) || newer(k)
    || (LISTS.includes(k) && joinLists(k, portal[k], v).length > (portal[k] || []).length));
  return rest.some(([k]) => !META.includes(k)) ? Object.fromEntries(rest) : null;
};

/** The kept copy after a change: the fields on top, and marked as not sent yet. What is added to is joined: a second open
 *  copy of the app may have added something else that is not sent yet. */
export const changedReport = (r = {}, fields, now = Date.now()) => ({
  ...r,
  ...fields,
  ...Object.fromEntries(LISTS.filter(k => r[k] && fields[k]).map(k => [k, joinLists(k, r[k], fields[k])])),
  keptAt: now,
  unsent: [...new Set([...(r.unsent || []), ...Object.keys(fields)])],
});

/** The fields still to send to the portal, or null. A copy kept before the portal took reports (no `unsent`) sends all. */
export const unsentOf = (r) => {
  if (!r) return null;
  const keys = (r.unsent || Object.keys(r).filter(k => !META.includes(k))).filter(k => k in r);
  return keys.length ? Object.fromEntries(keys.map(k => [k, r[k]])) : null;
};

/** The kept copy once `sent` reached the portal, or was refused for good: those fields are no longer unsent, unless they
 *  changed again while sending. */
export const afterSend = ({ notOn, ...r }, sent, refused = false) => ({
  ...r,
  refused: [...(r.refused || []).filter(k => !(k in sent)), ...(refused ? Object.keys(sent) : [])],
  unsent: (r.unsent || Object.keys(r).filter(k => !META.includes(k)))
    .filter(k => !(k in sent) || JSON.stringify(r[k]) !== JSON.stringify(sent[k])),
});

/** What the portal saved instead of what was sent: `kept` (2027-01-01), and the prices it did not take. */
export const keptOf = ({ kept, priceRefused, pricing, esignToken }) => ({ ...kept, ...(priceRefused && { pricing, esignToken }) });

/** The kept copy, or the ticket on the screen, with those values, unless a field was changed here again meanwhile. */
export const withKept = (t, sent, kept) => {
  const taken = Object.entries(kept).filter(([k]) => JSON.stringify(t[k]) === JSON.stringify(sent[k]));
  return taken.length ? { ...t, ...Object.fromEntries(taken) } : t;
};

/** The kept copy once the portal took `sent`. `ticket`: for the text of a NetSuite report that still has the refused prices. */
export const afterAnswer = (r, sent, answer, ticket) => {
  const { netsuiteReport, ...next } = withKept(afterSend(r, sent), sent, keptOf(answer));
  if (!netsuiteReport) return next;
  if (netsuiteReport.sentAt) return { ...next, netsuiteReport };
  // Somebody else finished the ticket first: the NetSuite case gets their report, not a second one.
  if (answer.keptWhy === 'done') return next;
  return { ...next, netsuiteReport: answer.priceRefused ? { ...netsuiteReport, text: netsuiteReportText({ ...ticket, ...next }) } : netsuiteReport };
};

/** A fee was entered: only jobs from before the arrival note replaced the fee (owner, 2026-12-22) have one. No fee
 *  entered gets no fee line (owner, 2026-12-15; "₱0.00" read as free). */
export const hasFee = (t) => (t.feeType && t.feeType !== 'fee') || parseFloat(t.serviceFee) > 0;

/** The service fee as the report shows it. */
export const feeLabel = (t) => (t.feeType === 'warranty' ? 'Warranty'
  : t.feeType === 'no_fee' ? 'No Service Fee (Free)'
  : `₱${parseFloat(t.serviceFee || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`);

/** The service charge beside a total: the checked price once there is one ('' = checked as free), else the arrival's fee. */
export const serviceText = (t) => {
  const pricing = pricingOf(t);
  if (pricing?.service) return peso(pricing.service);
  return hasFee(pricing ? { feeType: t.feeType } : t) ? feeLabel(t) : '';
};

const when = (iso) => (iso
  ? new Date(iso).toLocaleString('en-PH', { year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');

/** The Done report as text for the NetSuite case (the portal's Add report, which starts it with "Report by <FSE>
 *  (via Portal):"). Empty lines left out; under the portal's 4,000 characters with that lead. */
export const netsuiteReportText = (t) => {
  const used = [...(t.backupParts || []), ...(t.partsRequests || []).flatMap(r => r.parts || [])]
    .filter(p => p.usedOnSite).map(p => (p.qty ? `${p.name} × ${p.qty}` : p.name)).join(', ');
  return [
    ['', 'Service report (FSE app, Done)'],
    ['Machine', [t.productModel, t.serialNo && `Serial ${t.serialNo}`].filter(Boolean).join(' · ')],
    ['Diagnostic', t.diagnosticDone], ['Action done', t.serviceFindings], ['Recommendation', t.recommendation],
    ['Parts used', used], ['Service fee', serviceText(t)], ['Total', pricingOf(t) ? totalText(pricingOf(t)) : ''],
    ['Arrived', when(t.arrivalAt)], ['SR 2', t.arrivalNote], ['Done', when(t.closedAt)],
  ].filter(([, v]) => v).map(([k, v]) => (k ? `${k}: ${v}` : v)).join('\n').slice(0, 3900);
};

const BY_PHONE = ['hotline', 'remote'];
/** What a new ticket starts as (the portal's newTicketStatus): a call being taken, or a visit to make. */
export const newTicketStatus = (type) => (BY_PHONE.includes(type) ? 'support' : 'scheduled');

/**
 * The Scheduler status a step in the app saves (owner's list, 2026-12-22); the portal writes the same on the NetSuite
 * case. `t` = the ticket with the step's changes on top. undefined = the step changes no status.
 */
export const portalStatusFor = (status, t, role) => {
  if (status === 'ASSIGNED_FSE') return newTicketStatus(t.jobType);
  if (status === 'ONSITE') return t.arrivalAt ? 'ongoing' : 'toclient';
  // Support's is a call that needs a visit.
  if (status === 'SERVICE_PENDING') return role === 'fse' ? 'pending' : 'fail';
  if (status !== 'CLOSED') return undefined;
  // Done onsite: Service Done. Without going onsite: a Remote Support job L2 Done, any other L1 Done. Not said: by the job's type.
  if (t.serviceType === 'onsite') return 'success';
  if (t.jobType === 'remote') return 'l2done';
  return t.serviceType === 'phone_support' || t.jobType === 'hotline' ? 'l1done' : 'success';
};

/** Copies to drop: the job left the person's list and the copy was last changed over 45 days ago (the portal lists
 *  30 days), so a list that comes back short never drops recent work. */
export const staleReportIds = (all, listIds, now = Date.now()) => {
  const ids = new Set(listIds.map(String));
  return Object.keys(all).filter(id => !ids.has(id) && now - (all[id]?.keptAt || 0) > 45 * 864e5);
};

/** All kept copies after the person's own list was loaded (`before` = the copies when it was asked for): old ones of jobs no
 *  longer in it, and what the portal has too, leave the phone. */
export const afterLoad = (all, list, before) => {
  const left = { ...all };
  staleReportIds(all, list.map(t => t.id)).forEach(id => delete left[id]);
  for (const t of list) {
    if (!left[t.id]) continue;
    const rest = trimReport(left[t.id], t.job?.service_report, before[t.id]);
    if (rest) left[t.id] = rest.notOn ? { ...rest, notOn: 'retry' } : rest;   // in the list again: worth sending again
    else delete left[t.id];
  }
  return left;
};
