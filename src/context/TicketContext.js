import React, { createContext, useState, useContext, useEffect, useRef } from 'react';
import { Alert, AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from './AuthContext';
import { PORTAL_URL, IS_WEB, INSTALLED, OWN_DEVICE, REPORT_API, endSession, portalFetch, ticketFromJob, intakeOf } from '../utils/portal';
import { onPush } from '../utils/pwa';
import { photosOf } from '../utils/pricing';
import { withReport, afterLoad, keptOf, withKept, netsuiteReportText, portalStatusFor } from '../utils/reports';
import { openSaves, sendRound, withUpdate, withSteps, netsuiteToSend, isRefusal, newId, jobsKeyOf, msgsKeyOf } from '../utils/saves';

// Offline (on site without signal): the last list is kept on the person's own device (OWN_DEVICE; a browser can be a shared
// PC), so tickets, notes and client details still open; for an FSE the case messages too. Since 2027-01-02 also the list of
// Support and Branch Managers, with its people and branches (`team`). Per person; removed when they sign out or their session ends.
// What they do waits on the phone until the portal has it, also after that (saves.js).
// shortcut: the office list is one entry, without the arrival signatures (only an engineer's screens show them; up to 60 KB
// each); split it when it nears 2 MB (more cannot be read back on Android).
const saves = openSaves(AsyncStorage);
const pad = (n) => String(n).padStart(2, '0');
/** "2026-12-08 14:05" in the phone's time (fmtMsgDate's input). */
const localStamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
const OPEN_STATUSES = ['ASSIGNED_FSE', 'ONSITE', 'SERVICE_PENDING'];
const caseOf = (t) => (t.jtNo || '').replace(/\D/g, '');
const withoutArrivalSignature = (job) => (job.service_report?.arrivalSignature
  ? { ...job, service_report: { ...job.service_report, arrivalSignature: undefined } } : job);
// The client's contact person, number and concern, read from the case's intake message (the job has none).
const withIntake = (t, messages) => (messages ? { ...t, ...intakeOf(messages) } : t);

// Parts catalog from NetSuite
export const PARTS_CATALOG = [
  { code: 'ESPMI-0001', name: 'Thermal Print Head', category: 'Printer Parts', unit: 'pcs' },
  { code: 'ESPMI-0002', name: 'Paper Feed Roller', category: 'Printer Parts', unit: 'pcs' },
  { code: 'ESPMI-0003', name: 'Power Supply Board', category: 'Electronics', unit: 'pcs' },
  { code: 'ESPMI-0003B', name: 'Power Supply Board (Backup)', category: 'Electronics', unit: 'pcs' },
  { code: 'ESPMI-0004', name: 'Network Interface Card', category: 'Electronics', unit: 'pcs' },
  { code: 'ESPMI-0005', name: 'Ink Cartridge Black', category: 'Consumables', unit: 'pcs' },
  { code: 'ESPMI-0006', name: 'Ink Cartridge Color', category: 'Consumables', unit: 'set' },
  { code: 'ESPMI-0007', name: 'Toner Cartridge', category: 'Consumables', unit: 'pcs' },
  { code: 'ESPMI-0008', name: 'Fuser Unit', category: 'Printer Parts', unit: 'pcs' },
  { code: 'ESPMI-0009', name: 'Drum Unit', category: 'Printer Parts', unit: 'pcs' },
  { code: 'ESPMI-0010', name: 'Maintenance Kit', category: 'Consumables', unit: 'set' },
];

const TicketContext = createContext({});

const INITIAL_TICKETS = [
  {
    id: 't1',
    ticketNo: 'TKT-20260915-0001',
    clientName: 'ABC Corporation',
    clientEmail: 'abc@demo.com',
    contactPerson: 'Ricardo dela Vega',
    clientContact: '09171234567',
    clientAddress: '123 Rizal St., Makati City',
    channel: 'Support Hotline',
    concernType: 'Hardware Issue',
    concern: 'Printer not working, paper jam error keeps appearing even after clearing.',
    productModel: 'HP LaserJet Pro M404n',
    serialNo: 'PHBBJ12345',
    status: 'PENDING_ACCOUNTING',
    createdByName: 'Maria Santos',
    createdAt: new Date('2026-09-15T08:00:00'),
    updatedAt: new Date('2026-09-15T08:00:00'),
    assignedFSE: null,
    assignedFSEName: null,
    scheduledDate: null,
    history: [
      { status: 'OPEN', note: 'Ticket created by Support', by: 'Maria Santos', at: '2026-09-15T08:00:00' }
    ],
  },
  {
    id: 't2',
    ticketNo: 'TKT-20260915-0002',
    clientName: 'XYZ Trading',
    clientEmail: 'xyz@demo.com',
    contactPerson: 'Elena Macaraeg',
    clientContact: '09281234567',
    clientAddress: '456 Mabini Ave., Quezon City',
    channel: 'SMS/PMS',
    concernType: 'Network Problem',
    concern: 'Cannot connect to network, all workstations are offline since this morning.',
    productModel: 'Cisco Router RV340',
    serialNo: 'CSC98765',
    status: 'IN_ASSESSMENT',
    createdByName: 'Maria Santos',
    createdAt: new Date('2026-09-14T10:30:00'),
    updatedAt: new Date('2026-09-14T14:00:00'),
    assignedFSE: null,
    assignedFSEName: null,
    scheduledDate: null,
    history: [
      { status: 'OPEN', note: 'Ticket created by Support', by: 'Maria Santos', at: '2026-09-14T10:30:00' },
      { status: 'PENDING_ACCOUNTING', note: 'Forwarded for accounting approval', by: 'Maria Santos', at: '2026-09-14T11:00:00' },
      { status: 'IN_ASSESSMENT', note: 'Approved by Branch Manager - forwarded for Technical Assessment', by: 'Jose Reyes', at: '2026-09-14T14:00:00' },
    ],
  },
  {
    id: 't3',
    ticketNo: 'TKT-20260914-0003',
    clientName: 'DEF Enterprises',
    clientEmail: 'def@demo.com',
    contactPerson: 'Marlon Reyes',
    clientContact: '09391234567',
    clientAddress: '789 Luna Blvd., Pasig City',
    channel: 'AE/Sales',
    concernType: 'Software Issue',
    concern: 'POS system crashes every time a transaction is processed.',
    productModel: 'POS Terminal V2',
    serialNo: 'POS11223',
    status: 'ASSIGNED_FSE',
    createdByName: 'Maria Santos',
    createdAt: new Date('2026-09-13T09:00:00'),
    updatedAt: new Date('2026-09-14T09:00:00'),
    assignedFSE: '3',
    assignedFSEName: 'Juan dela Cruz',
    scheduledDate: 'September 16, 2026',
    history: [
      { status: 'OPEN', note: 'Ticket created by Support', by: 'Maria Santos', at: '2026-09-13T09:00:00' },
      { status: 'PENDING_ACCOUNTING', note: 'Forwarded for accounting approval', by: 'Maria Santos', at: '2026-09-13T09:30:00' },
      { status: 'IN_ASSESSMENT', note: 'Approved by Branch Manager', by: 'Jose Reyes', at: '2026-09-13T11:00:00' },
      { status: 'ESCALATED', note: 'Escalated for Onsite Service', by: 'Jose Reyes', at: '2026-09-13T14:00:00' },
      { status: 'ASSIGNED_FSE', note: 'Assigned to FSE: Juan dela Cruz | Scheduled: September 16, 2026', by: 'Jose Reyes', at: '2026-09-14T09:00:00' },
    ],
  },
  {
    id: 't4',
    ticketNo: 'TKT-20260913-0004',
    clientName: 'GHI Company',
    clientEmail: 'ghi@demo.com',
    contactPerson: 'Analiza Santos',
    clientContact: '09501234567',
    clientAddress: '321 Burgos St., Mandaluyong',
    channel: 'Support Hotline',
    concernType: 'Maintenance',
    concern: 'Requesting for preventive maintenance of all office equipment.',
    productModel: 'Various',
    serialNo: 'N/A',
    status: 'CLOSED',
    createdByName: 'Maria Santos',
    createdAt: new Date('2026-09-10T08:00:00'),
    updatedAt: new Date('2026-09-13T16:00:00'),
    assignedFSE: '3',
    assignedFSEName: 'Juan dela Cruz',
    scheduledDate: 'September 13, 2026',
    closedBy: 'Juan dela Cruz',
    serviceFindings: 'All equipment cleaned and checked. Replaced toner on 2 printers. Network cables re-terminated.',
    history: [
      { status: 'OPEN', note: 'Ticket created', by: 'Maria Santos', at: '2026-09-10T08:00:00' },
      { status: 'ASSIGNED_FSE', note: 'Assigned to Juan dela Cruz', by: 'Jose Reyes', at: '2026-09-11T09:00:00' },
      { status: 'ONSITE', note: 'FSE Juan dela Cruz started onsite service', by: 'Juan dela Cruz', at: '2026-09-13T09:00:00' },
      { status: 'CLOSED', note: 'Service completed. All equipment maintained.', by: 'Juan dela Cruz', at: '2026-09-13T16:00:00' },
    ],
  },
];

export const TicketProvider = ({ children }) => {
  const { user, userRole, viewAs, loading } = useAuth();
  const [tickets, setTickets] = useState(PORTAL_URL ? [] : INITIAL_TICKETS);
  // The list after signing in or switching View as is on its way: screens show a spinner, not "No orders".
  const [loadingJobs, setLoadingJobs] = useState(false);
  const [portalNotice, setPortalNotice] = useState('');
  // The list on screen is an older one, as the portal cannot be reached: { at: when it was loaded, "2026-12-08 14:05",
  // why: 'signal' (no internet, or too weak) or 'portal' (not answering right now) }.
  const [offline, setOffline] = useState(null);
  // Support and Branch Manager (portal mode): the people, branches and all jobs (leave included, for who is free).
  const [team, setTeam] = useState({ staff: [], branches: [], jobs: [], me: null });

  // Loads and sends take a while and timers start them: they look up here what is on screen and who is signed in by then.
  const latest = useRef(tickets);
  const show = (change) => { latest.current = change(latest.current); setTickets(latest.current); };
  const getTicket = (ticketId) => latest.current.find(t => t.id === ticketId);
  // Lists asked for and steps taken are counted, so it is known what came before what.
  const order = useRef(0);
  const onScreen = useRef(null); // the list on screen: { asked: its number, at: when it was loaded }
  const taken = useRef({});      // the last step the portal took per ticket: { ...step, order }
  const pictures = useRef({});   // the last change of a ticket's pictures: { photos, order }
  const me = useRef({});
  const view = `${user?.uid} ${userRole} ${viewAs?.staffId}`;
  if (me.current.view !== view) onScreen.current = { asked: ++order.current, at: null }; // a list asked for before is not for these screens
  me.current = { view, user, userRole, viewAs };
  const here = (uid) => me.current.user?.uid === uid;
  // Goes with what is sent: whose it is. On the web somebody else can have signed in to the portal in this browser; the
  // portal then refuses it, and it waits for this person.
  const forMe = () => IS_WEB && { for: me.current.user.uid };

  // `label` names the ticket in a message: it can be off the list by then.
  const labelOf = (t) => [t?.jtNo && `NetSuite# ${t.jtNo.replace(/^#/, '')}`, t?.customer].filter(Boolean).join(', ') || 'A ticket';

  /**
   * A step (the ticket's new status on the portal) and what was filled in. Both are written on the phone before they are
   * sent (2027-01-01): closing the app or a lost answer loses nothing.
   */
  const keep = (ticketId, step, details) => {
    if (!PORTAL_URL || !user || (!step && !Object.keys(details).length)) return;
    const { uid } = user, at = Date.now(), label = labelOf(getTicket(ticketId));
    saves.change(uid, s => withUpdate(s, ticketId, step, details, label, at)).then(async () => {
      const later = await sendWaiting();
      if (!later || later.sessionEnded || !here(uid)) return;
      if (!await saves.load(uid)) {
        Alert.alert('Keep the app open', 'Your update is not on the portal yet, and this phone could not keep it. Its storage may be full.\n\nKeep the app open: the update is sent by itself once it can be. Then free some space on this phone.');
      } else if (step && saves.now(uid).steps[ticketId]?.at === at) {
        Alert.alert('Saved on this phone', later.offline
          ? 'No internet, or the signal is too weak. This update is kept on this phone. Keep the app open, or open it again when you have signal, and it is sent.'
          : `${later.data?.error || 'The portal could not take it right now.'} This update is kept on this phone. Keep the app open, or open it again later, and it is sent.`);
      }
    });
  };

  // One sender for all that waits (sendRound), then the NetSuite reports: after each change, with each load, when the app
  // comes back to the screen and every minute. The answer: the error that means "later", or null.
  const sending = useRef(null);
  const again = useRef(false);
  const sendWaiting = () => {
    again.current = true; // what comes while it sends goes in one more round
    sending.current = sending.current || (async () => {
      try {
        let later = null;
        while (again.current) {
          again.current = false;
          later = await sendAll();
        }
        return later;
      } finally {
        sending.current = null;
      }
    })();
    return sending.current;
  };
  const sendAll = async () => {
    const { user, userRole, viewAs } = me.current;
    // A browser tab behind another page leaves it to the app in front, which may be open on this phone too: both would send.
    if (!user || viewAs || (!OWN_DEVICE && document.hidden)) return null;
    const { uid } = user;
    const refused = [];
    let outdated = false;
    const later = await sendRound(saves, uid, {
      send: (body) => portalFetch('/api/scheduler/my-jobs', { method: 'PATCH', body: { ...body, ...forMe() } }),
      here: () => here(uid),
      ticketOf: getTicket,
      onAnswer: ({ id, step, report, was, notOn }, answer, error) => {
        if (step) {
          if (!error) taken.current[id] = { ...step, order: ++order.current };
          else refused.push(step.label && !error.message.includes(step.label) ? `${step.label}: ${error.message}` : error.message);
          return;
        }
        const label = was.label || 'A ticket';
        if (error) {
          // Told once, not each time it is tried again.
          if (!was.notOn && userRole === 'fse') {
            Alert.alert('Report not saved to the portal', `${label}: ${error.message}\n\nWhat you filled in stays on this phone${notOn ? ' and is sent once you are on the ticket again' : ''}. Please tell the office.`);
          }
          return;
        }
        show(prev => prev.map(t => (t.id === id ? withKept(t, report, keptOf(answer)) : t)));
        if (answer.keptWhy) outdated = true; // signed, or finished by somebody else: the list does not say so yet
        if (answer.keptWhy === 'signed') {
          Alert.alert('Already signed', `${label}: the client already signed this report, so its parts, findings and prices stay as they were signed. Please tell the office if something is wrong in it.`);
        } else if (answer.priceRefused) {
          Alert.alert('Prices not changed', `${label}: ${answer.priceRefused === 'signed'
            ? 'the client already signed this report, so its prices stay as they were signed.'
            : 'a newer price check was saved from another phone. Please check the prices.'}`);
        }
      },
    });
    if (!here(uid)) return null;
    if (refused.length) Alert.alert('Not saved to the portal', refused.join('\n\n'));
    // The ticket itself changed since the list was loaded (cancelled, done by or given to someone else): load it again.
    if (refused.length || outdated) loadJobs();
    if (!later || later.status >= 500) sendNetsuite(); // not waited for: a slow NetSuite must not hold up the next step
    return later;
  };
  // A Done's report for the NetSuite case (kept with the job's details as `netsuiteReport`): sent once, again while
  // there is no signal; a refusal the portal explains (no access, locked case, NetSuite error) is told once, not retried.
  // One open copy of the app at a time (a browser tab beside the installed app): the other one then finds it sent, or takes
  // it next time. Two at once would both be added.
  const sendNetsuite = () => (IS_WEB && navigator.locks
    ? navigator.locks.request('fse-netsuite', { ifAvailable: true }, async (lock) => {
        const uid = me.current.user?.uid;
        if (!lock || !uid) return;
        await saves.load(uid); // what the other copy sent meanwhile
        if (here(uid)) await sendReports();
      })
    : sendReports());
  const sendingNetsuite = useRef(false);
  const sendReports = async () => {
    const { uid } = me.current.user;
    if (sendingNetsuite.current) return;
    sendingNetsuite.current = true;
    try {
      for (const [id, ns] of netsuiteToSend(saves.now(uid))) {
        if (!here(uid)) return;
        let result;
        try {
          await addCaseReport(ns.caseNo, ns.text, ns.fields);
          result = { sentAt: Date.now() };
        } catch (e) {
          // No signal, session ended, a host error page or NetSuite slow: next time (the portal skips a report already there).
          if (e.sessionEnded || !e.data?.error || e.status === 504) return;
          result = { error: e.message };
          Alert.alert('Report not added to NetSuite', `Case ${ns.caseNo}: ${e.message}\n\nThe ticket is closed. Add the report from the ticket's NetSuite messages, or in NetSuite.`);
        }
        await saves.change(uid, s => (s.reports[id]?.netsuiteReport?.text !== ns.text ? s // a newer Done came while sending: that one goes next
          : { ...s, reports: { ...s.reports, [id]: { ...s.reports[id], netsuiteReport: { ...ns, ...result } } } }));
      }
    } finally {
      sendingNetsuite.current = false;
    }
  };

  // By themselves: when the app comes back to the screen, when the browser is online again, and every minute. While the
  // list on screen is an older one, a new one is asked for too. Also when someone comes back on their own device to a list of
  // over 10 minutes ago, so without signal the bar says how old it is. An engineer in the installed web app gets a new one
  // each time: on an iPhone, tapping a notification only brings the app to the front.
  useEffect(() => {
    if (!PORTAL_URL || !user || viewAs) return undefined;
    const retry = () => (offline ? loadJobs() : sendWaiting());
    const recent = () => Date.now() - Date.parse((onScreen.current.at || '').replace(' ', 'T')) < 10 * 60 * 1000;
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') ((userRole === 'fse' ? INSTALLED || !recent() : OWN_DEVICE && !recent()) ? loadJobs : retry)();
    });
    const timer = setInterval(retry, 60 * 1000);
    // A phone says it is online a moment before it can reach anything, so the first try can fail: again a few seconds later.
    let over = false;
    const online = async () => {
      for (const ms of [0, 3000, 5000]) {
        await new Promise((resolve) => { setTimeout(resolve, ms); });
        if (over) return;
        await retry();
      }
    };
    if (IS_WEB) window.addEventListener('online', online);
    return () => {
      over = true;
      sub.remove();
      clearInterval(timer);
      if (IS_WEB) window.removeEventListener('online', online);
    };
  }, [user?.uid, userRole, viewAs, !!offline]);

  const NOT_ON_STAFF = "Your name is not on the Scheduler's staff list, so no jobs can be shown. Ask your Service Manager to add you.";

  // The NetSuite case status of each ticket, read through the portal like the web Scheduler does
  // (open to everyone with Scheduler access). Loaded after the list so a slow NetSuite never holds it up.
  // shortcut: the portal answers at most 600 case numbers per call; split the call if a list ever has more
  const loadCaseStatuses = async (list, uid) => {
    const nos = [...new Set(list.map(caseOf).filter(Boolean))];
    if (!nos.length) return;
    try {
      const { statuses = {} } = await portalFetch(`/api/scheduler/netsuite-cases?status=${nos.join(',')}`);
      show(prev => prev.map(t => (statuses[caseOf(t)] ? { ...t, nsStatus: statuses[caseOf(t)] } : t)));
      // Kept with the list on the phone, so 🔒 Closed in NetSuite still shows without signal.
      // Added to the kept ones: while viewing as someone, `list` is only a part of it.
      saves.changeCopy(jobsKeyOf(uid), (kept) => kept?.jobs && { ...kept, statuses: { ...kept.statuses, ...statuses } });
    } catch { /* NetSuite not set up on this portal, or not reachable: the tickets show without it */ }
  };

  /**
   * Loads the list and returns it; nothing when it could not be loaded. The steps that wait for the portal, or that it took
   * after this list was asked for, are put on top, so none goes back (2027-01-01).
   * `wait.over` set meanwhile: the caller went on without this list, which is then older than what is on screen.
   */
  const loadJobs = async (wait) => {
    const { user, userRole, viewAs } = me.current;
    if (!user) return undefined;
    const { uid } = user;
    const asked = ++order.current;
    const overtaken = () => asked < onScreen.current.asked; // a newer list is on screen, or it is somebody else's screen now
    const keeps = OWN_DEVICE && !viewAs; // kept for use without signal
    await saves.load(uid);
    sendWaiting(); // not waited for: a weak signal would hold up the list
    if (keeps && !onScreen.current.at) await showKept(user, userRole, overtaken).catch(() => {});
    const before = saves.now(uid).reports; // these may reach the portal after it has answered the list below
    try {
      // Worth a long wait: nothing on screen yet (staging may be waking up), or the office's long list on a slow signal.
      const own = userRole === 'fse' && !viewAs;
      const data = await portalFetch(own ? '/api/scheduler/my-jobs' : '/api/scheduler/team', own && onScreen.current.at ? {} : { limit: 90000 });
      if (overtaken()) return latest.current;
      const whose = data.email || data.me?.email; // nothing from an older portal
      if (IS_WEB && whose && whose.toLowerCase() !== uid.toLowerCase()) throw endSession();
      const onPortal = withSteps(data.jobs || [], Object.fromEntries(Object.entries(taken.current).filter(([, step]) => step.order > asked)));
      const team = userRole !== 'fse' && { staff: data.staff || [], branches: data.branches || [], me: data.me || null };
      if (keeps) saves.changeCopy(jobsKeyOf(uid), () => ({ at: localStamp(), ...(team ? { jobs: onPortal.map(withoutArrivalSignature), team } : { jobs: onPortal }) }));
      if (wait?.over) return undefined;
      const { steps, reports } = saves.now(uid);
      let jobs = withSteps(onPortal, steps);
      let owner = user;
      if (userRole === 'fse' && !viewAs) {
        setPortalNotice(data.staffId ? '' : NOT_ON_STAFF);
      } else {
        // Viewing as someone also loads the manager's own list; an FSE's view keeps only their jobs
        // (main employee or companion), the way /my-jobs picks them.
        setTeam({ staff: data.staff || [], branches: data.branches || [], jobs, me: data.me || null });
        // Leave and absences show too, as on the web calendar (each person's own entry).
        if (viewAs?.role === 'fse') jobs = jobs.filter(j => j.staff_id === viewAs.staffId || (j.extra_staff_ids || []).includes(viewAs.staffId));
        else owner = null;
        setPortalNotice(userRole === 'support' && !viewAs && !data.me?.staffId ? NOT_ON_STAFF : '');
      }
      // On top: each job's kept details (old copies, and what the portal has too, leave the phone), and its pictures when they
      // changed after this list was asked for.
      const list = jobs.map(j => ticketFromJob(j, owner)).map(t => withReport(t, reports[t.id], before[t.id]))
        .map(t => (pictures.current[t.id]?.order > asked ? { ...t, photos: pictures.current[t.id].photos } : t));
      if (!viewAs && Object.keys(reports).length) saves.change(uid, s => ({ ...s, reports: afterLoad(s.reports, list, before) }));
      onScreen.current = { asked, at: localStamp() };
      setOffline(null);
      show(() => list);
      loadCaseStatuses(list, uid);
      // An FSE's list (theirs, or viewed as them): the case messages give the cards the client's contact and concern.
      // shortcut: Support and Branch Manager lists (every team ticket) get them only when a ticket is opened
      if (userRole === 'fse') keepCaseMessages(list, uid);
      return list;
    } catch (e) {
      if (overtaken()) return latest.current;
      if (e.sessionEnded) return undefined;
      // No signal, or the portal is down: they go on with the list on screen, and a bar says how old it is.
      const goesOn = keeps && onScreen.current.at && (e.offline || (e.status && !isRefusal(e)));
      setOffline(goesOn ? { at: onScreen.current.at, why: e.offline ? 'signal' : 'portal' } : null);
      if (e.data?.noAccess) {
        onScreen.current = { asked, at: null };
        show(() => []);
        setPortalNotice(e.message);
        saves.forgetCopies();
      } else if (!goesOn) Alert.alert('Could not load the tickets', e.message);
      return undefined;
    }
  };

  // Nothing on screen yet: the list kept by the last load shows at once, with what waits for the portal on top, so a weak
  // signal does not keep anyone waiting. The new list takes its place. One kept under another role (an FSE became a manager) is not theirs.
  const showKept = async (user, role, overtaken) => {
    const owner = role === 'fse' ? user : null;
    const kept = await saves.copy(jobsKeyOf(user.uid));
    const messages = await saves.copy(msgsKeyOf(user.uid)) || {};
    if (!kept?.jobs || !kept.team !== !!owner || onScreen.current.at || overtaken()) return;
    const { steps, reports } = saves.now(user.uid);
    const jobs = withSteps(kept.jobs, steps);
    onScreen.current.at = kept.at;
    if (kept.team) setTeam({ ...kept.team, jobs });
    show(() => jobs.map(j => ticketFromJob(j, owner)).map(t => withIntake(t, messages[caseOf(t)]))
      .map(t => (kept.statuses?.[caseOf(t)] ? { ...t, nsStatus: kept.statuses[caseOf(t)] } : t))
      .map(t => withReport(t, reports[t.id])));
  };

  // The case messages of the open tickets, kept for offline and read for the client's contact and concern on the
  // cards. Only cases not kept yet are read (one NetSuite call
  // each); opening a ticket with signal reads its messages again and refreshes the kept copy. Closed tickets' messages leave the phone.
  const keepCaseMessages = async (list, uid) => {
    const open = [...new Set(list.filter(t => OPEN_STATUSES.includes(t.status)).map(caseOf).filter(Boolean))];
    const ofOpen = (all) => Object.fromEntries(Object.entries(all || {}).filter(([no]) => open.includes(no)));
    const kept = ofOpen(await saves.copy(msgsKeyOf(uid)));
    const showIntakes = () => show(prev => prev.map(t => withIntake(t, kept[caseOf(t)])));
    showIntakes(); // the kept ones at once; the rest after the reads below
    for (const no of open) {
      if (kept[no]) continue;
      if (!here(uid)) return;
      try {
        kept[no] = (await portalFetch(`/api/scheduler/netsuite-cases?messages=${no}`)).messages || [];
      } catch (e) {
        if (e.offline) break;
        /* NetSuite not set up or not reachable: read when the ticket is opened */
      }
    }
    showIntakes();
    // Not after a sign-out during the reads: the client details must leave the phone then. One refreshed meanwhile stays.
    if (OWN_DEVICE && here(uid)) saves.changeCopy(msgsKeyOf(uid), (now) => ({ ...kept, ...ofOpen(now) }));
  };

  const loadSeq = useRef(0);
  useEffect(() => {
    if (!PORTAL_URL) return;
    setOffline(null);
    if (!user) { show(() => []); return; }
    const seq = ++loadSeq.current; // only the latest load ends the spinner
    setLoadingJobs(true);
    loadJobs().finally(() => { if (seq === loadSeq.current) setLoadingJobs(false); });
  }, [user?.uid, userRole, viewAs?.staffId]);

  // A notification (a ticket scheduled, moved or cancelled) while the app is open: the list is loaded again.
  useEffect(() => (PORTAL_URL && user ? onPush(() => { loadJobs(); }) : undefined), [user?.uid]);

  // Signed out, the session ended, or somebody else signed in: the client details kept for offline leave the phone too.
  // A browser tab that could not check its sign-in leaves them: on Android the installed app keeps its own in the same storage.
  const signedIn = useRef(false);
  useEffect(() => {
    if (!PORTAL_URL) return;
    if (user || signedIn.current || (OWN_DEVICE && !loading)) saves.forgetCopies(user?.uid);
    signedIn.current = !!user;
  }, [user?.uid, loading]);

  const viewOnlyMessage = () => `You are viewing ${viewAs.name}'s screens, so nothing is saved. Tap Exit on the bar at the bottom to work as yourself.`;

  // Support and Branch Manager actions on the portal Scheduler (/api/scheduler/team). They throw the
  // portal's message so the screen can show it, and reload the list on success.
  // Refused because someone else changed the ticket (409): the list is loaded again too, so it opens as it is now.
  const reloadIfChanged = async (e) => { if (e.status === 409) await loadJobs(); throw e; };
  const sendTeam = async (method, body) => {
    if (viewAs) throw new Error(viewOnlyMessage());
    const result = await portalFetch('/api/scheduler/team', { method, body }).catch(reloadIfChanged);
    await loadJobs();
    return result;
  };
  // A browser can send a call again by itself when the connection drops: with an id that is still one ticket. A form that
  // can be saved again sends its own (PortalCreateTicketScreen).
  const createTicket = (body) => sendTeam('POST', { id: newId(), ...body });
  // `was`: the ticket's employee, date and status when Move was opened; the portal keeps what the office changed since.
  const assignTicket = (id, staffId, date, was) => sendTeam('PATCH', { id, staff_id: staffId, date, was });
  const lookupCase = async (caseNo) => (await portalFetch(`/api/scheduler/team?case=${encodeURIComponent(caseNo)}`)).case;
  // Cases matching what is typed so far (a portal without ?q answers with jobs, so: no list).
  const searchCases = async (text) => (await portalFetch(`/api/scheduler/team?q=${encodeURIComponent(text)}`)).cases || [];
  // The web Scheduler's 🔒 Close Case: the portal sets the case's status to CLOSED in NetSuite with the
  // closer's own NetSuite token (it refuses anyone without one) and logs it. Never while viewing as someone.
  // Branch Managers are the web Scheduler's job editors: they save and delete with its own job API
  // (/api/scheduler/jobs), so the web's rules and fields apply in the app too.
  const saveJob = async (job) => {
    if (viewAs) throw new Error(viewOnlyMessage());
    const result = await portalFetch('/api/scheduler/jobs', { method: 'POST', body: job }).catch(reloadIfChanged);
    await loadJobs();
    return result;
  };
  const deleteJob = async (id) => {
    if (viewAs) throw new Error(viewOnlyMessage());
    await portalFetch(`/api/scheduler/jobs?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
    await loadJobs();
  };
  // The NetSuite case's messages (the web ticket's Report panel): concern, contact, updates. Job editors only.
  // An FSE without internet gets the messages kept on the phone (keepCaseMessages), if any.
  const caseMessages = async (jtNo) => {
    const key = msgsKeyOf(user.uid);
    try {
      const messages = (await portalFetch(`/api/scheduler/netsuite-cases?messages=${encodeURIComponent(jtNo)}`)).messages || [];
      // A fresh read replaces the kept copy, so the site without signal shows the latest (only open tickets' cases are kept).
      saves.changeCopy(key, (all) => all && jtNo in all && { ...all, [jtNo]: messages });
      show(prev => prev.map(t => (caseOf(t) === jtNo ? withIntake(t, messages) : t)));
      return messages;
    } catch (e) {
      const kept = e.sessionEnded || e.data?.error ? null : (await saves.copy(key))?.[jtNo];
      if (kept) return kept;
      throw e;
    }
  };

  // Add report (the web Report panel's box, portal #149): an internal reply on the case, never sent to the customer.
  // The portal checks again that a technician is on a ticket with this case.
  const addCaseReport = async (caseNo, text, serviceReport) => {
    if (viewAs) throw new Error(viewOnlyMessage());
    return portalFetch('/api/scheduler/netsuite-cases', { method: 'POST', body: { action: 'report', caseNo, text, serviceReport, ...forMe() } });
  };

  const closeNetsuiteCase = async (ticket) => {
    if (viewAs) throw new Error(viewOnlyMessage());
    const caseNo = ticket.jtNo.replace(/\D/g, '');
    const result = await portalFetch('/api/scheduler/netsuite-cases', { method: 'POST', body: { action: 'close', caseNo } });
    if (result.status) {
      show(prev => prev.map(t => (caseOf(t) === caseNo ? { ...t, nsStatus: result.status } : t)));
      saves.changeCopy(jobsKeyOf(user.uid), (kept) => kept?.jobs && { ...kept, statuses: { ...kept.statuses, [caseNo]: result.status } });
    }
    return result;
  };

  const addTicket = (ticketData) => {
    const newTicket = {
      id: `t${Date.now()}`,
      ...ticketData,
      createdAt: new Date(),
      updatedAt: new Date(),
      history: [
        { status: 'OPEN', note: 'Ticket created by Support', by: ticketData.createdByName, at: new Date().toISOString() }
      ],
    };
    show(prev => [newTicket, ...prev]);
    return newTicket;
  };

  const updateTicket = (ticketId, updates, historyEntry) => {
    if (viewAs) { Alert.alert('View only', viewOnlyMessage()); return; }
    const current = getTicket(ticketId);
    const portalStatus = portalStatusFor(updates.status, { ...current, ...updates }, userRole);
    // A new reason is sent too: a job not started yet can already be Pending.
    // An FSE's reason is its own words: "Others" on the web, with the reason as the note.
    const step = portalStatus && (portalStatus !== current?.portalStatus || updates.pendingReason)
      ? { status: portalStatus, status_note: updates.pendingReason, ...(portalStatus === 'pending' && { pending_reason: 'others' }) } : null;
    // The status (and its note) is the portal's; everything else is kept on the phone, except the client's signature
    // (an image: the portal keeps it and the summary reads it again) and when they signed.
    const { status, pendingReason, signatureUri, signedAt, ...details } = updates;
    // An FSE's Done with an Action also goes on the NetSuite case as a report (sendNetsuite), for those the portal allows.
    const caseNo = caseOf(current || {});
    if (status === 'CLOSED' && details.serviceFindings && user?.canAddReports && caseNo) {
      details.netsuiteReport = {
        caseNo,
        text: netsuiteReportText({ ...current, ...updates }),
        // The case's Service Report fields (portal 2026-12-14; an older portal ignores them).
        fields: {
          diagnostic: details.diagnosticDone, action_done: details.serviceFindings,
          recommendation: details.recommendation || '',  // '' clears an earlier visit's
        },
      };
    }
    keep(ticketId, step, historyEntry ? { ...details, history: [...(current?.history || []), historyEntry] } : details);
    show(prev => prev.map(t => {
      if (t.id !== ticketId) return t;
      return {
        ...t,
        ...updates,
        ...(portalStatus && { portalStatus }),
        updatedAt: new Date(),
        history: historyEntry ? [...(t.history || []), historyEntry] : (t.history || []),
      };
    }));
  };

  const addPartsRequest = (ticketId, partsRequest) => {
    if (viewAs) { Alert.alert('View only', viewOnlyMessage()); return; }
    keep(ticketId, null, { partsRequests: [...(getTicket(ticketId)?.partsRequests || []), partsRequest] });
    show(prev => prev.map(t => {
      if (t.id !== ticketId) return t;
      return {
        ...t,
        partsRequests: [...(t.partsRequests || []), partsRequest],
        updatedAt: new Date(),
      };
    }));
  };

  const addBudgetRequest = (ticketId, budgetRequest) => {
    if (viewAs) { Alert.alert('View only', viewOnlyMessage()); return; }
    keep(ticketId, null, { budgetRequests: [...(getTicket(ticketId)?.budgetRequests || []), budgetRequest] });
    show(prev => prev.map(t => {
      if (t.id !== ticketId) return t;
      return {
        ...t,
        budgetRequests: [...(t.budgetRequests || []), budgetRequest],
        updatedAt: new Date(),
      };
    }));
  };

  // The report's pictures go straight to the portal (never kept to send later): without signal the error says so, and the
  // picture is still in the phone's gallery. The portal answers with the ticket's pictures as they are now.
  const changePhotos = async (ticketId, path, options, demoPhotos) => {
    if (viewAs) throw new Error(viewOnlyMessage());
    const photos = PORTAL_URL ? (await portalFetch(path, options)).photos : demoPhotos(photosOf(getTicket(ticketId) || {}));
    pictures.current[ticketId] = { photos, order: ++order.current };
    show(prev => prev.map(t => (t.id === ticketId ? { ...t, photos } : t)));
  };
  const addReportPhoto = (ticketId, kind, image) => changePhotos(ticketId, REPORT_API, { method: 'POST', body: { job_id: ticketId, kind, image } },
    (now) => [...now, { id: String(Date.now()), kind, by: user.name, uri: image }]);
  const removeReportPhoto = (ticketId, photoId) => changePhotos(ticketId, `${REPORT_API}?job_id=${encodeURIComponent(ticketId)}&photo=${encodeURIComponent(photoId)}`,
    { method: 'DELETE' }, (now) => now.filter(p => p.id !== photoId));

  const getTicketsByFSE = (fseUid) => tickets.filter(t => t.assignedFSE === fseUid);

  return (
    <TicketContext.Provider value={{ tickets, loadingJobs, addTicket, updateTicket, getTicket, getTicketsByFSE, addPartsRequest, addBudgetRequest, addReportPhoto, removeReportPhoto, refreshJobs: PORTAL_URL ? loadJobs : null, portalNotice, offlineSince: offline?.at || null, offlineWhy: offline?.why, team, createTicket, assignTicket, lookupCase, searchCases, closeNetsuiteCase, addCaseReport, saveJob, deleteJob, caseMessages }}>
      {children}
    </TicketContext.Provider>
  );
};

export const useTickets = () => useContext(TicketContext);
