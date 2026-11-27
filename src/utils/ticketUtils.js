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

// Connected to the portal, tickets are Scheduler jobs: show the Scheduler's own words and colours
// (red Pending, yellow Ongoing, orange Proceed to Onsite, green Successful, gray Cancelled).
const PORTAL_LABELS = {
  ASSIGNED_FSE: 'Pending', ONSITE: 'Ongoing', SERVICE_PENDING: 'Proceed to Onsite', CLOSED: 'Successful', CANCELLED: 'Cancelled',
};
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

/** The NetSuite case status as the web Scheduler words it: "NetSuite: Onsite Support · Service Done", or "🔒 Closed in NetSuite". Empty when unknown (demo mode). */
export const nsLabel = (t) => {
  const ns = t?.nsStatus;
  if (!ns) return '';
  if (ns.closed) return '🔒 Closed in NetSuite';
  const status = (ns.status || '—').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  return `NetSuite: ${status}${ns.serviceStatus ? ` · ${ns.serviceStatus}` : ''}`;
};

/** The day a ticket is scheduled ("Today", "Sep 16"). Scheduler jobs have a date but no time. */
export const dayOf = (t) => {
  const first = (t.scheduledDate || '').split(' to ')[0];
  if (/^\d{4}-\d{2}-\d{2}$/.test(first)) {
    const d = new Date(`${first}T00:00:00`);
    return d.toDateString() === new Date().toDateString()
      ? 'Today'
      : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  // Demo dates like "September 16, 2026": the phone's JS engine can't parse them, so read month and day.
  const m = first.match(/^([A-Za-z]{3})[a-z]*\.? (\d{1,2})/);
  return m ? `${m[1]} ${m[2]}` : '—';
};
