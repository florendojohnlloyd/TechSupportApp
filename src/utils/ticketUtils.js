import { PORTAL_URL, visitDateOf } from './portal';

export const TICKET_STATUSES = {
  OPEN: 'OPEN',
  PENDING_ACCOUNTING: 'PENDING_ACCOUNTING',
  ON_HOLD: 'ON_HOLD',
  IN_ASSESSMENT: 'IN_ASSESSMENT',
  ESCALATED: 'ESCALATED',
  PENDING_SCHEDULE: 'PENDING_SCHEDULE',
  ASSIGNED_FSE: 'ASSIGNED_FSE',
  ONSITE: 'ONSITE',
  SERVICE_PENDING: 'SERVICE_PENDING',
  CLOSED: 'CLOSED',
  CANCELLED: 'CANCELLED',
};

// The label of a job's status note, by its Scheduler status, in the list's words.
export const NOTE_LABEL = { fail: 'Proceed to Onsite note', cancel: 'Reason for cancellation' };

/**
 * The fields a Branch Manager's save sends (as the web form's jobOf): `f` the form, `staffIds` in the order picked (the
 * first is the main employee), `saved` the ticket as it was opened, for an edit.
 */
export const jobFields = (f, staffIds, staff, saved) => {
  const away = (type) => type === 'leave' || type === 'absent';
  const absence = away(f.type);
  // The form shows only the notes of NOTE_LABEL. One it never showed (e.g. "From the call: …" on a Scheduled ticket) stays.
  const unseen = !!saved && absence === away(saved.type) && (f.status === saved.status || !NOTE_LABEL[saved.status]);
  const typed = !absence && (NOTE_LABEL[f.status] || (!unseen && ['pending', 'support', 'toclient', 'ongoing'].includes(f.status)));
  return {
    date: f.date,
    end_date: f.type === 'installation' && f.end_date > f.date ? f.end_date : null,
    jt_no: absence ? '' : f.jt_no.trim(),
    staff_id: staffIds[0],
    extra_staff_ids: absence ? [] : staffIds.slice(1),
    branch_id: f.branch_id || staff.find(s => s.id === staffIds[0])?.home_branch_id || null,
    customer: absence ? '' : f.customer.trim(),
    type: f.type,
    type_other: f.type === 'others' ? f.type_other.trim() : '',
    status: absence ? 'pending' : f.status,
    status_note: typed ? f.status_note.trim() : unseen ? saved.status_note || '' : '',
    // Pending keeps its Why pending and Next visit date (web #159): the app has no fields for them.
    ...(saved && !absence && f.status === 'pending' ? { pending_reason: saved.pending_reason || null, next_visit_date: saved.next_visit_date || null } : {}),
    ...(absence ? {} : { location: f.location.trim(), machine: f.machine.trim(), serial_no: f.serial_no.trim(), jt_url: f.jt_url }),
  };
};

/** The Scheduler job as it was opened, for an edit (`was`): its own values, without the report and the client's signature. */
export const wasOf = (job) => Object.fromEntries(['date', 'end_date', 'jt_no', 'staff_id', 'extra_staff_ids', 'branch_id', 'customer',
  'location', 'machine', 'serial_no', 'type', 'type_other', 'status', 'status_note', 'jt_url', 'pending_reason', 'next_visit_date']
  .filter(k => k in job).map(k => [k, job[k]]));

export const getStatusLabel = (status) => {
  const labels = {
    OPEN: 'Open',
    PENDING_ACCOUNTING: 'Pending Approval',
    ON_HOLD: 'On Hold',
    IN_ASSESSMENT: 'In Assessment',
    ESCALATED: 'Escalated',
    PENDING_SCHEDULE: 'Pending Schedule',
    ASSIGNED_FSE: 'Assigned to FSE',
    ONSITE: 'Onsite',
    SERVICE_PENDING: 'Pending',
    CLOSED: 'Closed',
    CANCELLED: 'Cancelled',
  };
  return labels[status] || status;
};

export const getStatusColor = (status) => {
  const colors = {
    OPEN: '#2563EB',
    PENDING_ACCOUNTING: '#F59E0B',
    ON_HOLD: '#64748B',
    IN_ASSESSMENT: '#8B5CF6',
    ESCALATED: '#EC4899',
    PENDING_SCHEDULE: '#0891B2',
    ASSIGNED_FSE: '#0EA5E9',
    ONSITE: '#F97316',
    SERVICE_PENDING: '#EF4444',
    CLOSED: '#10B981',
    CANCELLED: '#64748B',
  };
  return colors[status] || '#94A3B8';
};

export const getStatusBg = (status) => {
  const bgs = {
    OPEN: '#DBEAFE',
    PENDING_ACCOUNTING: '#FEF3C7',
    ON_HOLD: '#F1F5F9',
    IN_ASSESSMENT: '#EDE9FE',
    ESCALATED: '#FCE7F3',
    PENDING_SCHEDULE: '#CFFAFE',
    ASSIGNED_FSE: '#E0F2FE',
    ONSITE: '#FFEDD5',
    SERVICE_PENDING: '#FEE2E2',
    CLOSED: '#D1FAE5',
    CANCELLED: '#F1F5F9',
  };
  return bgs[status] || '#F1F5F9';
};

/** Nothing left to do on the ticket. */
export const isDone = (status) => status === 'CLOSED' || status === 'CANCELLED';
/** Canceled, or moved to another day (Rescheduled): off the list of work, but nobody completed it. */
export const isCalledOff = (t) => t?.status === 'CANCELLED';

// The Scheduler's status list, in its order (owner, 2026-12-22): the same words in the app, the Scheduler and the
// NetSuite case's Service Status. The colours stay the app's own, by the ticket's app status.
export const PORTAL_STATUSES = [
  { key: 'support', label: 'Ongoing Support' }, { key: 'noupdate', label: 'No Update' }, { key: 'l1done', label: 'L1 Done' },
  { key: 'l2done', label: 'L2 Done' }, { key: 'fail', label: 'Proceed to Onsite' }, { key: 'scheduled', label: 'Scheduled' },
  { key: 'cancel', label: 'Canceled Service' }, { key: 'toclient', label: 'Going to Client' }, { key: 'ongoing', label: 'Ongoing Repair' },
  { key: 'success', label: 'Service Done' }, { key: 'pending', label: 'Pending' },
];
const PORTAL_LABEL = Object.fromEntries(PORTAL_STATUSES.map(s => [s.key, s.label]));
// Rescheduled flows like Canceled (portal.js) but was moved to another day, not called off.
const PORTAL_ONLY = { rescheduled: { label: 'Rescheduled', color: '#0D9488', bg: '#CCFBF1' } };
// A leave or absence has no job status: it reads On Leave / Absent in the type's colour.
const ABSENCE = { leave: { label: 'On Leave', color: '#B45309', bg: '#FEF3C7' }, absent: { label: 'Absent', color: '#DC2626', bg: '#FEE2E2' } };
const absenceOf = (t) => (PORTAL_URL ? ABSENCE[t?.jobType] : undefined);
/** Done, and its NetSuite case still waits for the Service Manager to close it: amber, not green yet. */
export const awaitsClose = (t) => t?.status === 'CLOSED' && !!t.nsStatus && !t.nsStatus.closed;
const shownOf = (t) => absenceOf(t) || (PORTAL_URL && (PORTAL_ONLY[t?.portalStatus]
  || (PORTAL_LABEL[t?.portalStatus] && {
    label: `${PORTAL_LABEL[t.portalStatus]}${awaitsClose(t) ? ' · for closing' : ''}`,
    ...(awaitsClose(t) && { color: '#B45309', bg: '#FEF3C7' }),
  }))) || undefined;
export const isAbsence = (t) => !!absenceOf(t);
export const statusLabelOf = (t) => shownOf(t)?.label || getStatusLabel(t?.status);
export const statusColorOf = (t) => shownOf(t)?.color || getStatusColor(t?.status);
export const statusBgOf = (t) => shownOf(t)?.bg || getStatusBg(t?.status);

/** The NetSuite case status as the web Scheduler words it: "NetSuite: Onsite Support · Service Done", or "🔒 Closed in NetSuite". Empty when unknown (demo mode). */
export const nsLabel = (t) => {
  const ns = t?.nsStatus;
  if (!ns) return '';
  if (ns.closed) return '🔒 Closed in NetSuite';
  const status = (ns.status || '—').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  return `NetSuite: ${status}${ns.serviceStatus ? ` · ${ns.serviceStatus}` : ''}`;
};

/** A date as YYYY-MM-DD in the phone's own time zone. */
export const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Every day a portal ticket covers (YYYY-MM-DD; several for a multi-day Installation, at most 31). Empty for demo dates. */
export const daysOf = (t) => {
  const [first, last] = (t.scheduledDate || '').split(' to ');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(first)) return [];
  const end = /^\d{4}-\d{2}-\d{2}$/.test(last || '') ? last : first;
  const out = [];
  for (const d = new Date(`${first}T00:00:00`); isoDay(d) <= end && out.length < 31; d.setDate(d.getDate() + 1)) out.push(isoDay(d));
  if (t.nextVisitDate && !out.includes(t.nextVisitDate)) out.push(t.nextVisitDate); // a web Pending's planned visit (#159)
  if (notClosedTag(t)) out.push(isoDay(new Date()));
  return out;
};

// The web Scheduler's "Not closed" rule (job-days.ts, 2026-11-27): a ticket whose day has passed and that is still
// Pending, Scheduled, Ongoing or No update also shows on today, until it is closed or done in NetSuite. Proceed to
// Onsite, leave and absence never carry over.
// shortcut: older than the portal sends (14 days for /team, 30 for /my-jobs) is not shown; and a NetSuite case re-opened
// after the ticket's last save still counts as done (the web compares the case's changedAt); add both if it matters.
const CARRY_OVER = new Set(['pending', 'scheduled', 'support', 'toclient', 'ongoing', 'noupdate']);
const NS_DONE = new Set(['SERVICE DONE', 'L1 DONE', 'L2 DONE']);
/** "Not closed – from Nov 26" (one-day ticket) or "Past EST end" (multi-day Installation) on a ticket carried over to today; else ''. */
export const notClosedTag = (t) => {
  const [first, last] = (t?.scheduledDate || '').split(' to ');
  const end = last || first;
  if (!PORTAL_URL || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end >= isoDay(new Date())) return '';
  if (!CARRY_OVER.has(t.portalStatus) || isAbsence(t)) return '';
  if (t.nextVisitDate && isoDay(new Date()) <= t.nextVisitDate) return ''; // waits for its Next visit date (web #159)
  const ns = t.nsStatus;
  if (ns && (ns.closed || NS_DONE.has((ns.serviceStatus || '').trim().toUpperCase()))) return '';
  if (last && last !== first) return 'Past EST end';
  return `Not closed – from ${new Date(`${first}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
};

const isIso = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const monthDay = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
/** A multi-day Installation's days, "Nov 25–28" or "Nov 30–Dec 2"; '' for a one-day ticket. */
const rangeOf = (first, last) => {
  if (!isIso(last) || last === first) return '';
  const [a, b] = [monthDay(first), monthDay(last)];
  return a.slice(0, 3) === b.slice(0, 3) ? `${a}–${b.slice(4)}` : `${a}–${b}`;
};

/** The day a ticket is scheduled ("Today", "Sep 16"), or its days for a multi-day Installation ("Nov 25–28"). Scheduler jobs have a date but no time. */
export const dayOf = (t) => {
  const [first, last] = (t.scheduledDate || '').split(' to ');
  if (isIso(first)) return rangeOf(first, last) || (first === isoDay(new Date()) ? 'Today' : monthDay(first));
  // Demo dates like "September 16, 2026": the phone's JS engine can't parse them, so read month and day.
  const m = first.match(/^([A-Za-z]{3})[a-z]*\.? (\d{1,2})/);
  return m ? `${m[1]} ${m[2]}` : '—';
};

/** The ticket's date in full, "Nov 28, 2026" ("Nov 25–28, 2026" for a multi-day Installation). Demo dates stay as written. */
export const fullDateOf = (t) => {
  const [first, last] = (t?.scheduledDate || '').split(' to ');
  if (!isIso(first)) return t?.scheduledDate || '';
  return `${rangeOf(first, last) || monthDay(first)}, ${(isIso(last) ? last : first).slice(0, 4)}`;
};

// Portal mode: how busy a person is on a day, from the Scheduler's jobs (leave and absence included).
export const dayLoad = (jobs, staffId, iso) => {
  // A web Pending's Next visit date (#159) is work that day too, as on the web calendar.
  const theirs = jobs.filter(j => (j.date === iso || visitDateOf(j) === iso) && (j.staff_id === staffId || (j.extra_staff_ids || []).includes(staffId)));
  if (theirs.some(j => j.type === 'leave')) return { text: 'On leave', free: false, off: true };
  if (theirs.some(j => j.type === 'absent')) return { text: 'Absent', free: false, off: true };
  const open = theirs.filter(j => !['success', 'cancel', 'rescheduled'].includes(j.status)).length;
  return open ? { text: `${open} job${open > 1 ? 's' : ''} that day`, free: false } : { text: 'Free that day', free: true };
};
