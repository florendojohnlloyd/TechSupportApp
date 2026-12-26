/**
 * JobDetailSheet — ES PRINT accept-ticket bottom sheet.
 */
import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, TextInput, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useTickets } from '../context/TicketContext';
import { getStatusLabel, statusLabelOf, NOTE_LABEL, fullDateOf } from '../utils/ticketUtils';
import { checklistParts } from '../utils/reports';
import BlurBottomSheet from './BlurBottomSheet';
import { PressableScale } from './Animated';
import CaseMessageList, { useCaseMessages } from './CaseMessages';

const PARTS_LIST = [
  '3 FLAT CABLE', 'AIR FILTER', 'AERODEV', 'ANALOG DIGITAL HEATER',
  'BEARING FOR TWO LEVEL SYNCROWHEEL', 'BRACKET PROTON', 'BRACKET XAAR 128',
  'CAPACITOR', 'CARRIAGE BOARD V.1.2', 'CARRIAGE BELT', 'CARRIAGE BOARD V.1.2D',
  'CARRIAGE BOARD V.1.3', 'CARRIAGE BOARD V.1.4', 'CARRIAGE BOARD V.1.5A',
  'CARRIAGE BOARD V.1.6', 'CARRIAGE CHAIN', 'DC AIR PUMP', 'DC INK PUMP',
  'DRYING FAN', 'ELECTROMAGNETIC VALVE (SOLENOID)', 'EMERGENCY STOP', 'EMI FILTER',
  'ENCODER SENSOR', 'ENCODER STRIP/RASTER BAR', 'FAN SMALL', 'FIBER OPTIC BLACK',
  'FIBER OPTIC BLUE', 'FIVE CABLE', 'FLEX CABLE KONIKA', 'FLEX CABLE OLD KONIKA',
  'FLEX CABLE PROTONS', 'FLEX CABLE XAAR 128', 'FRONT TAKE UP ROLLER MOTOR GEAR',
  'FUSE 10A', 'FUSE 20A', 'FUSE 2A', 'FUSE 3A', 'FUSE 5A',
  'FUSE BOX (KLDM30-32)', 'FUSE BOX (RT18-32)', 'FUSE BOX (RT14-20)',
  'FUSE BOX (RT28N-32) 500V', 'FUSE HOLDER', 'GREEN BUTTON', 'HEATER',
  'HEATER BAND', 'HEATER BOARD', 'HOSE', 'HOSE CONNECTOR', 'HOSE CONNECTOR FULL SET',
  'HOSE LID', 'INK BAG', 'INK FILTER', 'INK PUMP WITH INK BAG', 'INK SUPPLY CABLE',
  'INTERFACE BOARD BLUE', 'INTERFACE BOARD GREEN', 'INTERFACE BOARD RED',
  'INTERFACE BOARD XAAR', 'L BEARING', 'LEADSHINE SERVO MOTOR',
  'LIMIT SWITCH 2 TERMINAL', 'LIMIT SWITCH 3 TERMINAL', 'LOCK FOR CARRIAGE BELT',
  'LOCK FOR RING', 'LOCK FOR TENSION WHEEL', 'MAIN POWER BREAKER',
  'MAIN POWER BREAKER BLUE', 'MEDIA SENSOR', 'MOTOR WITH GEAR', 'MEDIA CLIP',
  'MEDIA CLIP XAAR', 'MEDIA LEVER', 'MEDIA TAKE UP SENSOR', 'PAPER ROLLER',
  'PCI BOARD V.1.1A', 'PCI BOARD V.1.2', 'PCI BOARD V.1.1', 'PCI BOARD V.2.3',
  'PCI CABLE XAAR', 'PITMAN SERVO MOTOR', 'POWER ADAPTOR', 'POWER CONVERTER',
  'POWER CORD', 'POWER SUPPLY A-100-36V', 'POWER SUPPLY A-100-35V',
  'POWER SUPPLY A-120-36V', 'POWER SUPPLY A-250-24V', 'POWER SUPPLY A-250-30V',
  'POWER SUPPLY A-300-28V', 'POWER SUPPLY A-35-12V', 'POWER SUPPLY A-400-24V',
  'POWER SUPPLY A-400-36V', 'POWER SUPPLY A-70-24V', 'POWER SUPPLY S-120-24',
  'PRESS WHEEL', 'PRESS WHEEL XAAR 128', 'PULLEY', 'PURGING BUTTON BLACK',
  'PURGING BUTTON CYAN', 'PURGING BUTTON MAGENTA', 'PURGING BUTTON SOLVENT',
  'PURGING BUTTON GREEN', 'PURGING BUTTON YELLOW', 'PURGING BUTTON WHITE',
  'PURGING BUTTON BLACK 6PINS', 'PURGING BUTTON MAGENTA 6PINS',
  'PURGING BUTTON CYAN 6PINS', 'PURGING BUTTON YELLOW 6PINS',
  'RED BUTTON', 'ROLLER ASSEMBLY', 'ROLLER HOLDER A&B', 'SERVO BOARD V.1.2',
  'SERVO DRIVER ACS606', 'SERVO DRIVER DCS810', 'SERVO DRIVER DB810A',
  'SERVO DRIVER DC810SE', 'SERVO MOTOR 57BL180', 'SERVO DRIVER DB810',
  'SERVO MOTOR WITH SERVO DRIVER', 'SLIDING PLATE', 'SOFT TUBE WITH CONNECTOR',
  'SOLE PLATE PROTON', 'SOLE PLATE XAAR', 'SOLENOID', 'SOLID STATE RELAY',
  'SOLID STATE RELAY (FOTEK)', 'SOLID STATE RELAY (IMAGER)', 'STOPPER',
  'SUBTANK 4 HOLES', 'SUBTANK 6 HOLES', 'SUBTANK BLACK', 'SWITCH 3 TERMINAL',
  'SWITCH FOR DRYING FAN', 'TAKE UP HOLDER A&B', 'TAKE UP MOTOR', 'TAKE UP ROLLER',
  'TENSIONING PULLEY', 'TENSIONING PULLEY SMALL', 'TENSIONING PULLEY BIG',
  'THERMAL PROTECTOR', 'THERMO COUPLES', 'TWO LEVEL SYNCROWHEEL',
  'UMC BOARD V.1.4', 'UMC BOARD V.1.4B', 'UMC BOARD V.1.4D', 'UMC BOARD V.1.9',
  'UMC BOARD WITH DONGLE', 'MYJET PARTS - UMC BOARD V.1.4E (Blue or Green)',
  'MYJET PARTS GEAR SERVO MOTOR X', 'MYJET PARTS - DIODE', 'MYJET PARTS - GRITTER RODS',
  'VACUUM RELAY', 'VACUUM SUCTION', 'VACUUM FAN', 'WIRE CONNECTING ROW',
  'WIRE FOR HEATER', 'X AXIS BELT 320', 'X AXIS BELT 376', 'Y AXIS BELT',
  'PHOTO PRINT (GETHRAY)', 'C-LOCK', 'SPRING',
  'SOLVENT DISPENSER (SPARE-NON MOVING)', 'GEAR SERVO MOTOR Y',
  'FRONT TAKE UP ROLLER MOTOR GEAR SMALL', 'FRONT TAKE UP ROLLER MOTOR GEAR MEDIUM',
  'FRONT TAKE UP ROLLER MOTOR GEAR BIG', 'FRONT TAKE UP ROLLER',
  'SENSOR FOR HEATER BOARD SET',
];

// ── Defined OUTSIDE main component — prevents unmount/remount on re-render ──

const StableSearchInput = React.memo(function StableSearchInput({
  value, onChangeText, onFocus, placeholder, placeholderTextColor, style,
}) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      onFocus={onFocus}
      placeholder={placeholder}
      placeholderTextColor={placeholderTextColor}
      style={style}
      autoCorrect={false}
      autoCapitalize="none"
      blurOnSubmit={false}
    />
  );
});

function CheckItem({ checked, onToggle, label, required, children, blue, isDark, textMain, textMuted }) {
  return (
    <View>
      <TouchableOpacity style={styles.checkRow} onPress={onToggle} disabled={!onToggle} activeOpacity={0.75}>
        <View style={[
          styles.checkbox,
          { borderColor: checked ? blue : (isDark ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.2)') },
          checked && { backgroundColor: blue },
        ]}>
          {checked && <Ionicons name="checkmark" size={14} color="#fff" />}
        </View>
        <Text style={[styles.checkLabel, { color: textMain }]}>{label}</Text>
        <View style={[styles.tag, {
          backgroundColor: required
            ? 'rgba(239,68,68,0.15)'
            : (isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.05)'),
        }]}>
          <Text style={[styles.tagText, { color: required ? '#F87171' : textMuted }]}>
            {required ? 'REQUIRED' : 'OPTIONAL'}
          </Text>
        </View>
      </TouchableOpacity>
      {children}
    </View>
  );
}

function InfoRow({ label, value, textMain, textMuted, last }) {
  return (
    <View style={[styles.infoRow, !last && styles.infoRowBorder]}>
      <Text style={[styles.infoLabel, { color: textMuted }]}>{label}:</Text>
      <Text style={[styles.infoValue, { color: textMain }]}>{value}</Text>
    </View>
  );
}

// ── Main Component ────────────────────────────────────────────
export default function JobDetailSheet({ visible, ticket, onClose, onOpenFull }) {
  const { isDark } = useTheme();
  const { user } = useAuth();
  const { updateTicket } = useTickets();
  const msgs = useCaseMessages(visible ? ticket?.jtNo : '');

  const [phase, setPhase]               = useState('view');
  const [jobTicket, setJobTicket]       = useState(false);
  const [jobTicketNo, setJobTicketNo]   = useState('');
  const [accounting, setAccounting]     = useState(false);
  const [budget, setBudget]             = useState(false);
  const [backupPart, setBackupPart]     = useState(false);
  const [selectedParts, setSelectedParts] = useState([]);
  const [partsSearch, setPartsSearch]     = useState('');
  const [showPartsDropdown, setShowPartsDropdown] = useState(true);

  const reset = useCallback(() => {
    setPhase('view');
    setJobTicket(false); setJobTicketNo('');
    setAccounting(false); setBudget(false);
    setBackupPart(false); setSelectedParts([]);
    setPartsSearch(''); setShowPartsDropdown(true);
  }, []);

  useEffect(() => {
    if (!visible) return;
    reset();
    // Portal jobs already carry their NetSuite job ticket number.
    if (ticket?.jtNo) { setJobTicket(true); setJobTicketNo(ticket.jtNo); }
  }, [visible, ticket?.id]);

  const addPart = useCallback((name) => {
    setSelectedParts(prev => {
      const existing = prev.find(p => p.name === name);
      if (existing) return prev.map(p => p.name === name ? { ...p, qty: p.qty + 1 } : p);
      return [...prev, { name, qty: 1 }];
    });
    setPartsSearch('');
    setShowPartsDropdown(false);
  }, []);

  const removePart = useCallback((name) => {
    setSelectedParts(prev => prev.filter(p => p.name !== name));
  }, []);

  const updateQty = useCallback((name, delta) => {
    setSelectedParts(prev => prev.map(p => {
      if (p.name !== name) return p;
      const next = p.qty + delta;
      return next < 1 ? null : { ...p, qty: next };
    }).filter(Boolean));
  }, []);

  const handlePartsSearchChange = useCallback((v) => {
    setPartsSearch(v);
    setShowPartsDropdown(true);
  }, []);

  const handlePartsSearchFocus  = useCallback(() => setShowPartsDropdown(true), []);
  const handlePartsSearchClear  = useCallback(() => { setPartsSearch(''); setShowPartsDropdown(true); }, []);
  const handleCloseDropdown     = useCallback(() => setShowPartsDropdown(false), []);
  const handleOpenDropdown      = useCallback(() => setShowPartsDropdown(true), []);

  const filteredParts = useMemo(() =>
    partsSearch.trim() === ''
      ? PARTS_LIST.slice(0, 30)
      : PARTS_LIST.filter(p => p.toLowerCase().includes(partsSearch.toLowerCase())).slice(0, 40),
  [partsSearch]);

  const handlePhoneSupport = () => {
    updateTicket(
      ticket.id,
      { serviceType: 'phone_support', checklistDone: true },
      {
        status: ticket.status,
        note: `FSE selected Phone Support — resolving remotely`,
        by: user.name,
        at: new Date().toISOString(),
      }
    );
    reset();
    onClose();
    if (onOpenFull) setTimeout(onOpenFull, 120);
  };

  // ── Early return AFTER all hooks ──────────────────────────────
  if (!ticket) return null;

  // Accounting Approval is the NetSuite case's checkbox, ticked by AR (owner, 2026-12-14: no onsite before it).
  // Unknown (an older portal, or NetSuite not read yet) falls back to the FSE's own tick as before.
  const nsApproved = ticket.nsStatus?.accountingApproved;
  const accountingOk = nsApproved ?? accounting;

  const canStart =
    jobTicket && jobTicketNo.trim().length > 0 &&
    accountingOk &&
    (!backupPart || selectedParts.length > 0); // optional (owner, 2026-12-14), but ticked needs a part

  const handleStartOnsite = () => {
    if (!canStart) return;
    const parts = [
      `Job Ticket #${jobTicketNo.trim()}`,
      'Accounting Approval ✓',
      budget ? 'Budget Request ✓' : null,
      backupPart ? `Back Up Part ✓ (${selectedParts.map(p => `${p.name} x${p.qty}`).join(', ')})` : null,
    ].filter(Boolean).join(', ');

    updateTicket(
      ticket.id,
      {
        serviceType: 'onsite',
        checklistDone: true,
        jobTicketNo: jobTicketNo.trim(),
        checklist: {
          jobTicketNo: jobTicketNo.trim(),
          accounting: accountingOk, budget, backupPart,
          backupParts: selectedParts.map(p => ({ code: p.name, name: p.name, qty: p.qty })),
        },
        backupParts: checklistParts(ticket, selectedParts, user.name),
      },
      {
        status: ticket.status,
        note: `${user.name} completed pre-onsite checklist. ${parts}.`,
        by: user.name,
        at: new Date().toISOString(),
      }
    );
    reset();
    onClose();
    if (onOpenFull) setTimeout(onOpenFull, 120);
  };

  // colours
  const cardBg   = isDark ? '#1A2640' : '#E8EEF8';
  const inputBg  = isDark ? '#0D1829' : '#DDEAF8';
  const border   = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
  const textMain = isDark ? '#F8FAFC' : '#0F172A';
  const textMuted= isDark ? '#94A3B8' : '#64748B';
  const blue     = '#3B82F6';
  const blueTxt  = '#60A5FA';
  const blueBg   = isDark ? 'rgba(59,130,246,0.15)' : 'rgba(59,130,246,0.1)';
  const statusLabel = statusLabelOf(ticket).toUpperCase();

  return (
    <BlurBottomSheet visible={visible} onClose={onClose} maxHeight={0.92}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 6 }}>
            <View style={[styles.badge, { backgroundColor: blueBg, borderColor: 'rgba(59,130,246,0.3)' }]}>
              <Text style={[styles.badgeText, { color: blueTxt }]}>{statusLabel}</Text>
            </View>
            <Text style={[styles.title, { color: textMain }]}>{ticket.clientName}</Text>
            <Text style={[styles.woId, { color: textMuted }]}>{ticket.ticketNo}</Text>
          </View>
          <TouchableOpacity
            onPress={onClose}
            style={[styles.closeBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.07)' }]}
          >
            <Ionicons name="close" size={18} color={textMuted} />
          </TouchableOpacity>
        </View>

        {/* Ticket Details */}
        <View style={[styles.card, { backgroundColor: cardBg, borderColor: border }]}>
          <Text style={[styles.cardTitle, { color: blueTxt }]}>SITE & CONTACT INFORMATION</Text>
          <InfoRow label="Customer Name" value={ticket.clientName}             textMain={textMain} textMuted={textMuted} />
          <InfoRow label="Location / Department" value={ticket.clientAddress || 'N/A'} textMain={textMain} textMuted={textMuted} />
          {ticket.contactPerson && <InfoRow label="Contact" value={ticket.contactPerson} textMain={textMain} textMuted={textMuted} />}
          <InfoRow label="Phone"     value={ticket.clientContact || 'N/A'} textMain={textMain} textMuted={textMuted} last />
        </View>

        <View style={[styles.card, { backgroundColor: cardBg, borderColor: border }]}>
          <Text style={[styles.cardTitle, { color: blueTxt }]}>CONCERN</Text>
          <InfoRow label="Job Type" value={ticket.concernType || 'N/A'}  textMain={textMain} textMuted={textMuted} />
          {/* Details: the client's concern from the case intake (a demo ticket's own); the Scheduler's note, when there is one */}
          <InfoRow label="Details" value={ticket.clientConcern || (ticket.job ? '' : ticket.concern) || 'N/A'} textMain={textMain} textMuted={textMuted} />
          {!!ticket.job && !!ticket.concern && <InfoRow label={NOTE_LABEL[ticket.portalStatus] || 'Note'} value={ticket.concern} textMain={textMain} textMuted={textMuted} />}
          <InfoRow label="Machine Model" value={ticket.productModel || 'N/A'} textMain={textMain} textMuted={textMuted} />
          <InfoRow label="Serial Number" value={ticket.serialNo || 'N/A'}     textMain={textMain} textMuted={textMuted} last />
        </View>

        {msgs && (
          <View style={[styles.card, { backgroundColor: cardBg, borderColor: border }]}>
            <Text style={[styles.cardTitle, { color: blueTxt }]}>NETSUITE MESSAGES{msgs.messages?.length ? ` (${msgs.messages.length})` : ''}</Text>
            <CaseMessageList {...msgs} />
          </View>
        )}

        {ticket.scheduledDate && (
          <View style={[styles.scheduleBanner, { backgroundColor: blueBg, borderColor: 'rgba(59,130,246,0.35)' }]}>
            <Ionicons name="calendar" size={18} color={blue} />
            <Text style={[styles.scheduleText, { color: blueTxt }]}>Scheduled: {fullDateOf(ticket)}</Text>
          </View>
        )}

        {/* Phase 1 — View */}
        {phase === 'view' && (
          <PressableScale style={[styles.startTicketBtn, { backgroundColor: '#EF4444' }]} onPress={() => setPhase('select_type')}>
            <Ionicons name="flash" size={18} color="#fff" />
            <Text style={styles.startTicketBtnText}>Accept Ticket</Text>
          </PressableScale>
        )}

        {/* Phase 1.5 — Select Service Type */}
        {phase === 'select_type' && (
          <>
            <TouchableOpacity style={[styles.backBtn, { borderColor: border }]} onPress={() => setPhase('view')} activeOpacity={0.75}>
              <Ionicons name="arrow-back" size={16} color={textMuted} />
              <Text style={[styles.backBtnText, { color: textMuted }]}>Back to Details</Text>
            </TouchableOpacity>

            <Text style={[styles.cardTitle, { color: blueTxt, marginBottom: 12, marginTop: 4 }]}>SELECT SERVICE TYPE</Text>

            <View style={{ flexDirection: 'row', gap: 12 }}>
              <PressableScale
                style={{
                  backgroundColor: isDark ? 'rgba(34,197,94,0.15)' : 'rgba(34,197,94,0.1)',
                  borderColor: 'rgba(34,197,94,0.4)',
                  borderWidth: 1,
                  borderRadius: 14,
                  padding: 18,
                  flex: 1,
                  alignItems: 'center',
                  gap: 8,
                }}
                onPress={handlePhoneSupport}
              >
                <Ionicons name="call-outline" size={32} color="#22C55E" />
                <Text style={{ fontSize: 14, fontWeight: '800', color: '#22C55E' }}>Phone Support</Text>
                <Text style={{ fontSize: 11, textAlign: 'center', color: textMuted }}>Resolve remotely via phone call</Text>
              </PressableScale>

              <PressableScale
                style={{
                  backgroundColor: isDark ? 'rgba(239,68,68,0.15)' : 'rgba(239,68,68,0.1)',
                  borderColor: 'rgba(239,68,68,0.4)',
                  borderWidth: 1,
                  borderRadius: 14,
                  padding: 18,
                  flex: 1,
                  alignItems: 'center',
                  gap: 8,
                }}
                onPress={() => setPhase('checklist')}
              >
                <Ionicons name="car-outline" size={32} color="#EF4444" />
                <Text style={{ fontSize: 14, fontWeight: '800', color: '#EF4444' }}>Onsite</Text>
                <Text style={{ fontSize: 11, textAlign: 'center', color: textMuted }}>Travel to client site</Text>
              </PressableScale>
            </View>
          </>
        )}

        {/* Phase 2 — Checklist */}
        {phase === 'checklist' && (
          <>
            <TouchableOpacity style={[styles.backBtn, { borderColor: border }]} onPress={() => setPhase('select_type')} activeOpacity={0.75}>
              <Ionicons name="arrow-back" size={16} color={textMuted} />
              <Text style={[styles.backBtnText, { color: textMuted }]}>Back to Details</Text>
            </TouchableOpacity>

            <View style={[styles.card, { backgroundColor: cardBg, borderColor: border }]}>
              <Text style={[styles.cardTitle, { color: blueTxt }]}>REQUIRED TASK CHECKLIST</Text>

              {/* 1. Job Ticket */}
              <CheckItem
                checked={jobTicket} onToggle={() => setJobTicket(v => !v)}
                label="Job Ticket" required
                blue={blue} isDark={isDark} textMain={textMain} textMuted={textMuted}
              >
                {jobTicket && (
                  <View style={[styles.numberBox, { backgroundColor: inputBg, borderColor: border }]}>
                    <Ionicons name="pricetag-outline" size={16} color={textMuted} />
                    <TextInput
                      value={jobTicketNo}
                      onChangeText={setJobTicketNo}
                      placeholder="Enter job ticket number..."
                      placeholderTextColor={textMuted}
                      keyboardType="number-pad"
                      style={[styles.numberInput, { color: textMain }]}
                    />
                  </View>
                )}
              </CheckItem>

              {/* 2. Accounting Approval */}
              <CheckItem
                checked={accountingOk} onToggle={nsApproved === undefined ? () => setAccounting(v => !v) : undefined}
                label="Accounting Approval" required
                blue={blue} isDark={isDark} textMain={textMain} textMuted={textMuted}
              >
                {nsApproved !== undefined && (
                  <View style={styles.partsHintRow}>
                    <Ionicons name={nsApproved ? 'checkmark-circle-outline' : 'time-outline'} size={13} color={nsApproved ? '#34D399' : '#F87171'} />
                    <Text style={[styles.partsHintText, nsApproved && { color: '#34D399' }]}>
                      {nsApproved
                        ? 'Approved by accounting in NetSuite'
                        : `Waiting for accounting to approve it in NetSuite. ${Platform.OS === 'web' ? 'Press Refresh' : 'Pull down'} on Home to check again.`}
                    </Text>
                  </View>
                )}
              </CheckItem>

              {/* 3. Budget Request */}
              <CheckItem
                checked={budget} onToggle={() => setBudget(v => !v)}
                label="Budget Request" required={false}
                blue={blue} isDark={isDark} textMain={textMain} textMuted={textMuted}
              />

              {/* 4. Back Up Part */}
              <CheckItem
                checked={backupPart}
                onToggle={() => {
                  const next = !backupPart;
                  setBackupPart(next);
                  if (!next) { setSelectedParts([]); setPartsSearch(''); setShowPartsDropdown(true); }
                }}
                label="Back Up Part" required={false}
                blue={blue} isDark={isDark} textMain={textMain} textMuted={textMuted}
              >
                {backupPart && (
                  <View style={[styles.partsDropdown, { backgroundColor: isDark ? '#0D1829' : '#F0F6FF', borderColor: border }]}>

                    {/* Search */}
                    <View style={[styles.partsSearchRow, { backgroundColor: isDark ? '#141F33' : '#FFFFFF', borderColor: showPartsDropdown ? blue : border }]}>
                      <Ionicons name="search-outline" size={15} color={textMuted} />
                      <StableSearchInput
                        value={partsSearch}
                        onChangeText={handlePartsSearchChange}
                        onFocus={handlePartsSearchFocus}
                        placeholder="Type to search parts..."
                        placeholderTextColor={textMuted}
                        style={[styles.partsSearchInput, { color: textMain }]}
                      />
                      {partsSearch.length > 0 && (
                        <TouchableOpacity onPress={handlePartsSearchClear}>
                          <Ionicons name="close-circle" size={15} color={textMuted} />
                        </TouchableOpacity>
                      )}
                    </View>

                    {/* Dropdown list */}
                    {showPartsDropdown && (
                      <ScrollView nestedScrollEnabled style={{ maxHeight: 200 }} keyboardShouldPersistTaps="handled">
                        {filteredParts.length === 0
                          ? <Text style={[styles.noPartsText, { color: textMuted }]}>No parts found</Text>
                          : filteredParts.map((part, i) => {
                            const alreadyAdded = selectedParts.some(p => p.name === part);
                            return (
                              <TouchableOpacity
                                key={i}
                                style={[styles.partDropdownItem, { borderBottomColor: border }, alreadyAdded && { backgroundColor: blueBg }]}
                                onPress={() => addPart(part)}
                                activeOpacity={0.75}
                              >
                                <Text style={[styles.partDropdownText, { color: alreadyAdded ? blueTxt : textMain }]} numberOfLines={1}>
                                  {part}
                                </Text>
                                {alreadyAdded
                                  ? <Ionicons name="checkmark-circle" size={16} color={blueTxt} />
                                  : <Ionicons name="add-circle-outline" size={16} color={textMuted} />}
                              </TouchableOpacity>
                            );
                          })
                        }
                      </ScrollView>
                    )}

                    {showPartsDropdown && filteredParts.length > 0 && (
                      <TouchableOpacity style={[styles.closeDropdownRow, { borderTopColor: border }]} onPress={handleCloseDropdown}>
                        <Text style={[styles.closeDropdownText, { color: textMuted }]}>Close</Text>
                      </TouchableOpacity>
                    )}

                    {/* Selected parts */}
                    {selectedParts.length > 0 && (
                      <View style={[styles.addedPartsCard, { borderTopColor: border }]}>
                        <TouchableOpacity style={styles.openDropdownRow} onPress={handleOpenDropdown}>
                          <Ionicons name="add-circle-outline" size={14} color={blue} />
                          <Text style={[styles.openDropdownText, { color: blue }]}>Add more parts</Text>
                        </TouchableOpacity>
                        {selectedParts.map((part, i) => (
                          <View key={part.name} style={[styles.addedPartRow, i < selectedParts.length - 1 && { borderBottomWidth: 1, borderBottomColor: border }]}>
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.addedPartName, { color: textMain }]} numberOfLines={2}>{part.name}</Text>
                            </View>
                            <View style={[styles.stepper, { backgroundColor: inputBg, borderColor: border }]}>
                              <TouchableOpacity onPress={() => updateQty(part.name, -1)} style={styles.stepBtn} activeOpacity={0.7}>
                                <Text style={[styles.stepBtnText, { color: blueTxt }]}>−</Text>
                              </TouchableOpacity>
                              <Text style={[styles.qtyText, { color: textMain }]}>{part.qty}</Text>
                              <TouchableOpacity onPress={() => updateQty(part.name, 1)} style={styles.stepBtn} activeOpacity={0.7}>
                                <Text style={[styles.stepBtnText, { color: blueTxt }]}>+</Text>
                              </TouchableOpacity>
                            </View>
                            <TouchableOpacity onPress={() => removePart(part.name)} style={styles.removeBtn} activeOpacity={0.75}>
                              <Ionicons name="trash-outline" size={15} color="#F87171" />
                            </TouchableOpacity>
                          </View>
                        ))}
                      </View>
                    )}

                    {selectedParts.length === 0 && (
                      <View style={styles.partsHintRow}>
                        <Ionicons name="alert-circle-outline" size={13} color="#F87171" />
                        <Text style={styles.partsHintText}>Select at least 1 part to proceed</Text>
                      </View>
                    )}
                  </View>
                )}
              </CheckItem>

              <Text style={[styles.hint, { color: textMuted }]}>
                Complete all required items to enable onsite service.
              </Text>
            </View>

            <PressableScale
              style={[styles.acceptBtn, { backgroundColor: canStart ? '#3B82F6' : (isDark ? '#1E293B' : '#CBD5E1') }]}
              onPress={handleStartOnsite}
              disabled={!canStart}
            >
              <Ionicons name={canStart ? 'arrow-forward-circle' : 'lock-closed'} size={17} color={canStart ? '#fff' : textMuted} />
              <Text style={[styles.acceptBtnText, { color: canStart ? '#fff' : textMuted }]}>
                {canStart ? 'Done — Open Ticket' : 'Complete Checklist First'}
              </Text>
            </PressableScale>
          </>
        )}

        <View style={{ height: 32 }} />
      </ScrollView>
    </BlurBottomSheet>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 20 },
  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16, gap: 12 },
  badge: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  title: { fontSize: 20, fontWeight: '800', lineHeight: 26 },
  woId: { fontSize: 12, fontWeight: '600' },
  closeBtn: { width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center', marginTop: 2 },
  card: { borderRadius: 14, padding: 16, marginBottom: 12, borderWidth: 1 },
  cardTitle: { fontSize: 11, fontWeight: '800', letterSpacing: 0.7, marginBottom: 12 },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 7 },
  infoRowBorder: { borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' },
  infoLabel: { fontSize: 13, fontWeight: '600', width: 104 }, // fits the Scheduler's longer labels on two lines
  infoValue: { fontSize: 13, flex: 1, lineHeight: 18 },
  scheduleBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 },
  scheduleText: { fontSize: 13, fontWeight: '700' },
  startTicketBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, paddingVertical: 16, marginTop: 4 },
  startTicketBtnText: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 0.3 },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, alignSelf: 'flex-start', marginBottom: 12 },
  backBtnText: { fontSize: 13, fontWeight: '600' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 },
  checkbox: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, justifyContent: 'center', alignItems: 'center' },
  checkLabel: { fontSize: 14, fontWeight: '600', flex: 1 },
  tag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  tagText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.4 },
  numberBox: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 10, borderWidth: 1, paddingHorizontal: 12, marginLeft: 34, marginBottom: 6, marginTop: 2 },
  numberInput: { flex: 1, fontSize: 14, paddingVertical: 11 },
  hint: { fontSize: 11, marginTop: 8, fontStyle: 'italic' },
  acceptBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, paddingVertical: 16 },
  acceptBtnText: { fontSize: 16, fontWeight: '800', letterSpacing: 0.3 },
  partsDropdown: { marginLeft: 34, marginBottom: 8, marginTop: 4, borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  partsSearchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderBottomWidth: 1, paddingHorizontal: 12, paddingVertical: 8 },
  partsSearchInput: { flex: 1, fontSize: 13, paddingVertical: 4 },
  partDropdownItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 13, borderBottomWidth: 1 },
  partDropdownText: { fontSize: 13, flex: 1, marginRight: 8 },
  closeDropdownRow: { paddingVertical: 11, alignItems: 'center', borderTopWidth: 1 },
  closeDropdownText: { fontSize: 13, fontWeight: '600' },
  addedPartsCard: { borderTopWidth: 1, paddingTop: 4 },
  openDropdownRow: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 10 },
  openDropdownText: { fontSize: 12, fontWeight: '700' },
  addedPartRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 10, gap: 8 },
  addedPartName: { fontSize: 13, fontWeight: '600', lineHeight: 18 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 10, borderWidth: 1, overflow: 'hidden' },
  stepBtn: { width: 32, height: 34, justifyContent: 'center', alignItems: 'center' },
  stepBtnText: { fontSize: 18, fontWeight: '700', lineHeight: 22 },
  qtyText: { width: 28, textAlign: 'center', fontSize: 14, fontWeight: '800' },
  removeBtn: { width: 30, height: 30, justifyContent: 'center', alignItems: 'center' },
  noPartsText: { fontSize: 13, textAlign: 'center', paddingVertical: 14 },
  partsHintRow: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 8 },
  partsHintText: { color: '#F87171', fontSize: 11 },
});
