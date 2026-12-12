// What is filled in on a job (findings, fee, arrival, parts, the ticket's notes). Only the status reaches the portal,
// so the app keeps the rest on the phone per person and puts it back on the job after every load. Kept through
// sign-out and session end (else lost).

export const reportsKeyOf = (uid) => `@techsupport_reports:${uid}`;

/** The ticket with its kept details on top. */
export const withReport = (t, r) => {
  if (!r) return t;
  const { keptAt, ...details } = r;
  return { ...t, ...details };
};

/** Copies to drop: the job left the person's list and the copy was last changed over 45 days ago (the portal lists
 *  30 days), so a list that comes back short never drops recent work. */
export const staleReportIds = (all, listIds, now = Date.now()) => {
  const ids = new Set(listIds.map(String));
  return Object.keys(all).filter(id => !ids.has(id) && now - (all[id]?.keptAt || 0) > 45 * 864e5);
};
