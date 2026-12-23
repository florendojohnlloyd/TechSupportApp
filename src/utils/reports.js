// What is filled in on a job (findings, arrival note and signature, parts, the ticket's notes). The portal keeps it per job
// (/api/scheduler/my-jobs, `service_report`); the app also keeps a copy on the phone per person, put back on the job
// after every load, so nothing is lost offline or before the portal has it. `unsent` lists the fields the portal
// has not taken yet. Kept through sign-out and session end (else lost).

export const reportsKeyOf = (uid) => `@techsupport_reports:${uid}`;

const META = ['keptAt', 'unsent'];

/**
 * Until 2026-12-22 an FSE's Done stayed Ongoing on the portal until the case was closed. Those jobs (Ongoing with the
 * Done report) still read as done, so nobody does the visit again. Done now saves its own status (portalStatusFor), so
 * a job set back to Ongoing Repair after a newer Done is open again.
 */
export const oldDone = (t) => (t?.portalStatus === 'ongoing' && t.closedBy && t.closedAt < '2026-12-23' ? { ...t, status: 'CLOSED', portalStatus: 'success' } : t);

/** The ticket with its kept details on top. */
export const withReport = (t, r) => {
  if (!r) return t;
  const details = { ...r };
  META.forEach(k => delete details[k]);
  return oldDone({ ...t, ...details });
};

/** The kept copy after a change: the fields on top, and marked as not sent yet. */
export const changedReport = (r = {}, fields, now = Date.now()) => ({
  ...r,
  ...fields,
  keptAt: now,
  unsent: [...new Set([...(r.unsent || []), ...Object.keys(fields)])],
});

/** The fields still to send to the portal, or null. A copy kept before the portal took reports (no `unsent`) sends all. */
export const unsentOf = (r) => {
  if (!r) return null;
  const keys = (r.unsent || Object.keys(r).filter(k => !META.includes(k))).filter(k => k in r);
  return keys.length ? Object.fromEntries(keys.map(k => [k, r[k]])) : null;
};

/** The kept copy once `sent` reached the portal (or never will): those fields are no longer unsent, unless they
 *  changed again while sending. */
export const afterSend = (r, sent) => ({
  ...r,
  unsent: (r.unsent || Object.keys(r).filter(k => !META.includes(k)))
    .filter(k => !(k in sent) || JSON.stringify(r[k]) !== JSON.stringify(sent[k])),
});

/** A fee was entered: only jobs from before the arrival note replaced the fee (owner, 2026-12-22) have one. No fee
 *  entered gets no fee line (owner, 2026-12-15; "₱0.00" read as free). */
export const hasFee = (t) => (t.feeType && t.feeType !== 'fee') || parseFloat(t.serviceFee) > 0;

/** The service fee as the report shows it. */
export const feeLabel = (t) => (t.feeType === 'warranty' ? 'Warranty'
  : t.feeType === 'no_fee' ? 'No Service Fee (Free)'
  : `₱${parseFloat(t.serviceFee || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`);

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
    ['Parts used', used], ['Service fee', hasFee(t) ? feeLabel(t) : ''],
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
