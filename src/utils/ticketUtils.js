import { PORTAL_URL } from './portal';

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

// Connected to the portal, tickets are Scheduler jobs: the words and colour coding of the web calendar's legend
// (red Pending, yellow Ongoing, orange Proceed to Onsite, green Done, gray No update and Cancelled). The text
// colours are one shade darker than the web's dots so they stay readable on a phone.
const PORTAL_LABELS = {
  ASSIGNED_FSE: 'Pending', ONSITE: 'Ongoing', SERVICE_PENDING: 'Proceed to Onsite', CLOSED: 'Done', CANCELLED: 'Cancelled',
};
// The Scheduler form's label for a job's status note (JobModal statusNoteLabel), by the job's status.
export const NOTE_LABEL = { fail: 'Proceed to Onsite note', ongoing: 'Ongoing note', cancel: 'Reason for cancellation' };
const PORTAL_COLORS = {
  ASSIGNED_FSE: '#DC2626', ONSITE: '#CA8A04', SERVICE_PENDING: '#EA580C', CLOSED: '#10B981', CANCELLED: '#64748B',
};
const PORTAL_BGS = {
  ASSIGNED_FSE: '#FEE2E2', ONSITE: '#FEF9C3', SERVICE_PENDING: '#FFEDD5', CLOSED: '#D1FAE5', CANCELLED: '#F1F5F9',
};

export const getStatusLabel = (status) => {
  if (PORTAL_URL && PORTAL_LABELS[status]) return PORTAL_LABELS[status];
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
  if (PORTAL_URL && PORTAL_COLORS[status]) return PORTAL_COLORS[status];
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
  if (PORTAL_URL && PORTAL_BGS[status]) return PORTAL_BGS[status];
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

// A ticket's status as the Scheduler shows it. Scheduler statuses with no app status of their own keep the app flow
// of the one they map to (portal.js), with the Scheduler's word and colour: No update (the FSE has not reported)
// and Scheduled flow like Pending, so the FSE can still start them; Rescheduled flows like Cancelled.
const PORTAL_ONLY = {
  noupdate: { label: 'No update', color: '#64748B', bg: '#F1F5F9' },
  scheduled: { label: 'Scheduled', color: '#7C3AED', bg: '#EDE9FE' },
  rescheduled: { label: 'Rescheduled', color: '#0D9488', bg: '#CCFBF1' },
};
// A leave or absence has no job status: it reads On Leave / Absent in the type's colour.
const ABSENCE = { leave: { label: 'On Leave', color: '#B45309', bg: '#FEF3C7' }, absent: { label: 'Absent', color: '#DC2626', bg: '#FEE2E2' } };
const absenceOf = (t) => (PORTAL_URL ? ABSENCE[t?.jobType] : undefined);
const shownOf = (t) => absenceOf(t) || (PORTAL_URL ? PORTAL_ONLY[t?.portalStatus] : undefined);
export const isAbsence = (t) => !!absenceOf(t);
export const statusLabelOf = (t) => shownOf(t)?.label || getStatusLabel(t?.status);
export const statusColorOf = (t) => shownOf(t)?.color || getStatusColor(t?.status);
export const statusBgOf = (t) => shownOf(t)?.bg || getStatusBg(t?.status);

// The web Scheduler's job type colours (the left edge of each calendar chip).
export const TYPE_COLORS = {
  installation: '#4F46E5', onsite: '#2563EB', hotline: '#EA580C', remote: '#0D9488', others: '#475569', leave: '#D97706', absent: '#EF4444',
};
export const typeColorOf = (t) => TYPE_COLORS[t?.jobType] || '#94A3B8';

// Home filters in portal mode: All, then the Scheduler's statuses in its legend's order, with counts.
const STATUS_ORDER = ['Pending', 'Scheduled', 'Ongoing', 'Proceed to Onsite', 'Done', 'No update', 'Cancelled', 'Rescheduled'];
export const statusFilters = (list) => [
  { key: 'all', label: `All (${list.length})` },
  ...STATUS_ORDER.map(l => ({ key: l, label: `${l} (${list.filter(t => statusLabelOf(t) === l).length})` })),
];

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
  if (notClosedTag(t)) out.push(isoDay(new Date()));
  return out;
};

// The web Scheduler's "Not closed" rule (job-days.ts, 2026-11-27): a ticket whose day has passed and that is still
// Pending, Scheduled, Ongoing or No update also shows on today, until it is closed or done in NetSuite. Proceed to
// Onsite, leave and absence never carry over.
// shortcut: older than the portal sends (14 days for /team, 30 for /my-jobs) is not shown; and a NetSuite case re-opened
// after the ticket's last save still counts as done (the web compares the case's changedAt); add both if it matters.
const CARRY_OVER = new Set(['pending', 'scheduled', 'ongoing', 'noupdate']);
const NS_DONE = new Set(['SERVICE DONE', 'L1 DONE', 'L2 DONE']);
/** "Not closed – from Nov 26" (one-day ticket) or "Past EST end" (multi-day Installation) on a ticket carried over to today; else ''. */
export const notClosedTag = (t) => {
  const [first, last] = (t?.scheduledDate || '').split(' to ');
  const end = last || first;
  if (!PORTAL_URL || !/^\d{4}-\d{2}-\d{2}$/.test(end) || end >= isoDay(new Date())) return '';
  if (!CARRY_OVER.has(t.portalStatus) || isAbsence(t)) return '';
  const ns = t.nsStatus;
  if (ns && (ns.closed || NS_DONE.has((ns.serviceStatus || '').trim().toUpperCase()))) return '';
  if (last && last !== first) return 'Past EST end';
  return `Not closed – from ${new Date(`${first}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
};

/** The day a ticket is scheduled ("Today", "Sep 16"), or its days for a multi-day Installation ("Nov 25–28"). Scheduler jobs have a date but no time. */
export const dayOf = (t) => {
  const [first, last] = (t.scheduledDate || '').split(' to ');
  if (/^\d{4}-\d{2}-\d{2}$/.test(first)) {
    const label = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    if (/^\d{4}-\d{2}-\d{2}$/.test(last || '') && last !== first) {
      const [a, b] = [label(first), label(last)];
      return a.slice(0, 3) === b.slice(0, 3) ? `${a}–${b.slice(4)}` : `${a}–${b}`;
    }
    return first === isoDay(new Date()) ? 'Today' : label(first);
  }
  // Demo dates like "September 16, 2026": the phone's JS engine can't parse them, so read month and day.
  const m = first.match(/^([A-Za-z]{3})[a-z]*\.? (\d{1,2})/);
  return m ? `${m[1]} ${m[2]}` : '—';
};

// Portal mode: how busy a person is on a day, from the Scheduler's jobs (leave and absence included).
export const dayLoad = (jobs, staffId, iso) => {
  const theirs = jobs.filter(j => j.date === iso && (j.staff_id === staffId || (j.extra_staff_ids || []).includes(staffId)));
  if (theirs.some(j => j.type === 'leave')) return { text: 'On leave', free: false, off: true };
  if (theirs.some(j => j.type === 'absent')) return { text: 'Absent', free: false, off: true };
  const open = theirs.filter(j => !['success', 'cancel', 'rescheduled'].includes(j.status)).length;
  return open ? { text: `${open} job${open > 1 ? 's' : ''} that day`, free: false } : { text: 'Free that day', free: true };
};
