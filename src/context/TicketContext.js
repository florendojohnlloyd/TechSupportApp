import React, { createContext, useState, useContext, useEffect } from 'react';
import { Alert } from 'react-native';
import { useAuth } from './AuthContext';
import { PORTAL_URL, portalFetch, ticketFromJob, STATUS_TO_PORTAL } from '../utils/portal';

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
  const { user } = useAuth();
  const [tickets, setTickets] = useState(PORTAL_URL ? [] : INITIAL_TICKETS);

  // shortcut: no push when a manager assigns a job; FSEs pull down to refresh until push notifications are added
  const loadJobs = () => portalFetch('/api/scheduler/my-jobs')
    .then(({ jobs }) => setTickets((jobs || []).map(j => ticketFromJob(j, user))))
    .catch(e => Alert.alert('Could not load your jobs', e.message));

  useEffect(() => {
    if (!PORTAL_URL) return;
    if (!user) { setTickets([]); return; }
    loadJobs();
  }, [user?.uid]);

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
    setTickets(prev => [newTicket, ...prev]);
    return newTicket;
  };

  const updateTicket = (ticketId, updates, historyEntry) => {
    const portalStatus = STATUS_TO_PORTAL[updates.status];
    if (PORTAL_URL && portalStatus && updates.status !== getTicket(ticketId)?.status) {
      // shortcut: no offline queue, a failed save only alerts; add one if FSEs must work without signal
      portalFetch('/api/scheduler/my-jobs', {
        method: 'PATCH',
        body: { id: ticketId, status: portalStatus, status_note: updates.pendingReason },
      }).catch(e => Alert.alert('Not saved to the portal', e.message));
    }
    setTickets(prev => prev.map(t => {
      if (t.id !== ticketId) return t;
      return {
        ...t,
        ...updates,
        updatedAt: new Date(),
        history: historyEntry ? [...(t.history || []), historyEntry] : (t.history || []),
      };
    }));
  };

  const addPartsRequest = (ticketId, partsRequest) => {
    setTickets(prev => prev.map(t => {
      if (t.id !== ticketId) return t;
      return {
        ...t,
        partsRequests: [...(t.partsRequests || []), partsRequest],
        updatedAt: new Date(),
      };
    }));
  };

  const addBudgetRequest = (ticketId, budgetRequest) => {
    setTickets(prev => prev.map(t => {
      if (t.id !== ticketId) return t;
      return {
        ...t,
        budgetRequests: [...(t.budgetRequests || []), budgetRequest],
        updatedAt: new Date(),
      };
    }));
  };

  const getTicket = (ticketId) => tickets.find(t => t.id === ticketId);

  const getTicketsByFSE = (fseUid) => tickets.filter(t => t.assignedFSE === fseUid);

  return (
    <TicketContext.Provider value={{ tickets, addTicket, updateTicket, getTicket, getTicketsByFSE, addPartsRequest, addBudgetRequest, refreshJobs: PORTAL_URL ? loadJobs : null }}>
      {children}
    </TicketContext.Provider>
  );
};

export const useTickets = () => useContext(TicketContext);
