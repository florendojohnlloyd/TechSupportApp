// What is filled in on a job (findings, fee, arrival, parts, the ticket's notes). The portal keeps it per job
// (/api/scheduler/my-jobs, `service_report`); the app also keeps a copy on the phone per person, put back on the job
// after every load, so nothing is lost offline or before the portal has it. `unsent` lists the fields the portal
// has not taken yet. Kept through sign-out and session end (else lost).

export const reportsKeyOf = (uid) => `@techsupport_reports:${uid}`;

const META = ['keptAt', 'unsent'];

/** The ticket with its kept details on top. */
export const withReport = (t, r) => {
  if (!r) return t;
  const details = { ...r };
  META.forEach(k => delete details[k]);
  return { ...t, ...details };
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

/** Copies to drop: the job left the person's list and the copy was last changed over 45 days ago (the portal lists
 *  30 days), so a list that comes back short never drops recent work. */
export const staleReportIds = (all, listIds, now = Date.now()) => {
  const ids = new Set(listIds.map(String));
  return Object.keys(all).filter(id => !ids.has(id) && now - (all[id]?.keptAt || 0) > 45 * 864e5);
};
