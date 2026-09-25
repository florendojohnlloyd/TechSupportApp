/**
 * JobDetailSheet — ES PRINT accept-ticket bottom sheet.
 *
 * Flow:
 *   1. FSE taps "Accept Ticket" on the Home screen → sheet opens in VIEW mode
 *   2. FSE taps "Accept Ticket" → sheet switches to CHECKLIST mode
 *      • Job Ticket (required) — text input for ticket number
 *      • Accounting Approval (required)
 *      • Budget Request (optional)
 *      • Back Up Part (required) — when checked, shows a dropdown list
 *        of parts from PARTS_CATALOG; FSE can select one or more parts.
 *        Selected parts are stored as backupParts: [{ code, name }] on the ticket.
 *   3. All required items done → "Done — Open Ticket" unlocked
 */
import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, TextInput, FlatList,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useTickets, PARTS_CATALOG } from '../context/TicketContext';
import { getStatusLabel } from '../utils/ticketUtils';
import BlurBottomSheet from './BlurBottomSheet';
import { PressableScale } from './Animated';

export default function JobDetailSheet({ visible, ticket, onClose, onOpenFull }) {
  const { isDark } = useTheme();
  const { user } = useAuth();
  const { updateTicket } = useTickets();

  const [phase, setPhase] = useState('view');

  // Checklist state
  const [jobTicket, setJobTicket]       = useState(false);
  const [jobTicketNo, setJobTicketNo]   = useState('');
  const [accounting, setAccounting]     = useState(false);
  const [budget, setBudget]             = useState(false);
  const [backupPart, setBackupPart]     = useState(false);
  // Parts selection
  const [selectedParts, setSelectedParts] = useState([]); // [{ code, name }]
  const [partsSearch, setPartsSearch]     = useState('');

  const reset = () => {
    setPhase('view');
    setJobTicket(false); setJobTicketNo('');
    setAccounting(false); setBudget(false);
    setBackupPart(false); setSelectedParts([]); setPartsSearch('');
  };

  useEffect(() => {
    if (visible) reset();
  }, [visible, ticket?.id]);

  if (!ticket) return null;

  // Back Up Part requires at least 1 part selected
  const canStart =
    jobTicket && jobTicketNo.trim().length > 0 &&
    accounting &&
    backupPart && selectedParts.length > 0;

  const handleStartOnsite = () => {
    if (!canStart) return;
    const parts = [
      `Job Ticket #${jobTicketNo.trim()}`,
      'Accounting Approval ✓',
      budget ? 'Budget Request ✓' : null,
      `Back Up Part ✓ (${selectedParts.map(p => p.name).join(', ')})`,
    ].filter(Boolean).join(', ');

    updateTicket(
      ticket.id,
      {
        checklistDone: true,
        jobTicketNo: jobTicketNo.trim(),
        checklist: {
          jobTicketNo: jobTicketNo.trim(),
          accounting,
          budget,
          backupPart,
          backupParts: selectedParts,
        },
        backupParts: selectedParts,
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

  const togglePart = (part) => {
    setSelectedParts(prev => {
      const exists = prev.find(p => p.code === part.code);
      if (exists) return prev.filter(p => p.code !== part.code);
      return [...prev, { code: part.code, name: part.name }];
    });
  };

  const filteredParts = PARTS_CATALOG.filter(p =>
    partsSearch.trim() === '' ||
    p.name.toLowerCase().includes(partsSearch.toLowerCase()) ||
    p.code.toLowerCase().includes(partsSearch.toLowerCase())
  );

  // ── colours ──────────────────────────────────────────────────
  const cardBg   = isDark ? '#1A2640' : '#E8EEF8';
  const inputBg  = isDark ? '#0D1829' : '#DDEAF8';
  const border   = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
  const textMain = isDark ? '#F8FAFC' : '#0F172A';
  const textMuted= isDark ? '#94A3B8' : '#64748B';
  const blue     = '#3B82F6';
  const blueTxt  = '#60A5FA';
  const blueBg   = isDark ? 'rgba(59,130,246,0.15)' : 'rgba(59,130,246,0.1)';
  const statusLabel = getStatusLabel(ticket.status).toUpperCase();

  // ── Sub-component ─────────────────────────────────────────────
  const CheckItem = ({ checked, onToggle, label, required, children }) => (
    <View>
      <TouchableOpacity style={styles.checkRow} onPress={onToggle} activeOpacity={0.75}>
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

  return (
    <BlurBottomSheet visible={visible} onClose={onClose} maxHeight={0.92}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* ── Header ── */}
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 6 }}>
            <View style={[styles.badge, { backgroundColor: blueBg, borderColor: 'rgba(59,130,246,0.3)' }]}>
              <Text style={[styles.badgeText, { color: blueTxt }]}>{statusLabel}</Text>
            </View>
            <Text style={[styles.title, { color: textMain }]}>{ticket.clientName}</Text>
            <Text style={[styles.woId, { color: textMuted }]}>#{ticket.ticketNo}</Text>
          </View>
          <TouchableOpacity
            onPress={onClose}
            style={[styles.closeBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.07)' }]}
          >
            <Ionicons name="close" size={18} color={textMuted} />
          </TouchableOpacity>
        </View>

        {/* ── Ticket Details (always visible) ── */}
        <View style={[styles.card, { backgroundColor: cardBg, borderColor: border }]}>
          <Text style={[styles.cardTitle, { color: blueTxt }]}>SITE & CONTACT INFORMATION</Text>
          <InfoRow label="Facility"  value={ticket.clientName}             textMain={textMain} textMuted={textMuted} />
          <InfoRow label="Address"   value={ticket.clientAddress || 'N/A'} textMain={textMain} textMuted={textMuted} />
          <InfoRow label="Contact"   value={ticket.clientContact || 'N/A'} textMain={textMain} textMuted={textMuted} />
          {ticket.contactPerson
            ? <InfoRow label="Person" value={ticket.contactPerson} textMain={textMain} textMuted={textMuted} last />
            : <InfoRow label="Contact" value={ticket.clientContact || 'N/A'} textMain={textMain} textMuted={textMuted} last />
          }
        </View>

        <View style={[styles.card, { backgroundColor: cardBg, borderColor: border }]}>
          <Text style={[styles.cardTitle, { color: blueTxt }]}>CONCERN</Text>
          <InfoRow label="Type"    value={ticket.concernType || 'N/A'}   textMain={textMain} textMuted={textMuted} />
          <InfoRow label="Details" value={ticket.concern || 'N/A'}       textMain={textMain} textMuted={textMuted} />
          <InfoRow label="Model"   value={ticket.productModel || 'N/A'}  textMain={textMain} textMuted={textMuted} />
          <InfoRow label="Serial"  value={ticket.serialNo || 'N/A'}      textMain={textMain} textMuted={textMuted} last />
        </View>

        {ticket.scheduledDate && (
          <View style={[styles.scheduleBanner, { backgroundColor: blueBg, borderColor: 'rgba(59,130,246,0.35)' }]}>
            <Ionicons name="calendar" size={18} color={blue} />
            <Text style={[styles.scheduleText, { color: blueTxt }]}>Scheduled: {ticket.scheduledDate}</Text>
          </View>
        )}

        {/* ── PHASE 1: View mode — Show "Accept Ticket" button ── */}
        {phase === 'view' && (
          <PressableScale
            style={[styles.startTicketBtn, { backgroundColor: '#EF4444' }]}
            onPress={() => setPhase('checklist')}
          >
            <Ionicons name="flash" size={18} color="#fff" />
            <Text style={styles.startTicketBtnText}>Accept Ticket</Text>
          </PressableScale>
        )}

        {/* ── PHASE 2: Checklist mode ── */}
        {phase === 'checklist' && (
          <>
            <TouchableOpacity
              style={[styles.backBtn, { borderColor: border }]}
              onPress={() => setPhase('view')}
              activeOpacity={0.75}
            >
              <Ionicons name="arrow-back" size={16} color={textMuted} />
              <Text style={[styles.backBtnText, { color: textMuted }]}>Back to Details</Text>
            </TouchableOpacity>

            <View style={[styles.card, { backgroundColor: cardBg, borderColor: border }]}>
              <Text style={[styles.cardTitle, { color: blueTxt }]}>REQUIRED TASK CHECKLIST</Text>

              {/* 1. Job Ticket */}
              <CheckItem
                checked={jobTicket}
                onToggle={() => setJobTicket(v => !v)}
                label="Job Ticket"
                required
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
                checked={accounting}
                onToggle={() => setAccounting(v => !v)}
                label="Accounting Approval"
                required
              />

              {/* 3. Budget Request (optional) */}
              <CheckItem
                checked={budget}
                onToggle={() => setBudget(v => !v)}
                label="Budget Request"
                required={false}
              />

              {/* 4. Back Up Part — with parts dropdown */}
              <CheckItem
                checked={backupPart}
                onToggle={() => {
                  const next = !backupPart;
                  setBackupPart(next);
                  if (!next) { setSelectedParts([]); setPartsSearch(''); }
                }}
                label="Back Up Part"
                required
              >
                {backupPart && (
                  <View style={[styles.partsDropdown, { backgroundColor: isDark ? '#0D1829' : '#F0F6FF', borderColor: border }]}>
                    {/* Search */}
                    <View style={[styles.partsSearchRow, { backgroundColor: isDark ? '#141F33' : '#FFFFFF', borderColor: border }]}>
                      <Ionicons name="search-outline" size={15} color={textMuted} />
                      <TextInput
                        value={partsSearch}
                        onChangeText={setPartsSearch}
                        placeholder="Search parts..."
                        placeholderTextColor={textMuted}
                        style={[styles.partsSearchInput, { color: textMain }]}
                      />
                      {partsSearch.length > 0 && (
                        <TouchableOpacity onPress={() => setPartsSearch('')}>
                          <Ionicons name="close-circle" size={15} color={textMuted} />
                        </TouchableOpacity>
                      )}
                    </View>

                    {/* Selected count badge */}
                    {selectedParts.length > 0 && (
                      <View style={styles.selectedBadgeRow}>
                        <View style={[styles.selectedBadge, { backgroundColor: 'rgba(59,130,246,0.15)', borderColor: 'rgba(59,130,246,0.3)' }]}>
                          <Ionicons name="checkmark-circle" size={12} color={blue} />
                          <Text style={[styles.selectedBadgeText, { color: blue }]}>
                            {selectedParts.length} part{selectedParts.length > 1 ? 's' : ''} selected
                          </Text>
                        </View>
                        <TouchableOpacity onPress={() => setSelectedParts([])}>
                          <Text style={[styles.clearPartsText, { color: '#F87171' }]}>Clear all</Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    {/* Parts list */}
                    <View style={styles.partsList}>
                      {filteredParts.length === 0 ? (
                        <Text style={[styles.noPartsText, { color: textMuted }]}>No parts found</Text>
                      ) : filteredParts.map(part => {
                        const isSelected = !!selectedParts.find(p => p.code === part.code);
                        return (
                          <TouchableOpacity
                            key={part.code}
                            style={[
                              styles.partItem,
                              { borderColor: isSelected ? blue : border },
                              isSelected && { backgroundColor: isDark ? 'rgba(59,130,246,0.15)' : 'rgba(59,130,246,0.08)' },
                            ]}
                            onPress={() => togglePart(part)}
                            activeOpacity={0.75}
                          >
                            <View style={[
                              styles.partCheckbox,
                              { borderColor: isSelected ? blue : (isDark ? 'rgba(255,255,255,0.25)' : 'rgba(0,0,0,0.2)') },
                              isSelected && { backgroundColor: blue },
                            ]}>
                              {isSelected && <Ionicons name="checkmark" size={11} color="#fff" />}
                            </View>
                            <View style={{ flex: 1 }}>
                              <Text style={[styles.partItemName, { color: isSelected ? blue : textMain }]} numberOfLines={1}>
                                {part.name}
                              </Text>
                              <Text style={[styles.partItemCode, { color: textMuted }]}>
                                {part.code} · {part.category}
                              </Text>
                            </View>
                            <Text style={[styles.partItemUnit, { color: textMuted }]}>{part.unit}</Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>

                    {/* Validation hint */}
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

            {/* Submit */}
            <PressableScale
              style={[
                styles.acceptBtn,
                { backgroundColor: canStart ? '#3B82F6' : (isDark ? '#1E293B' : '#CBD5E1') },
              ]}
              onPress={handleStartOnsite}
              disabled={!canStart}
            >
              <Ionicons
                name={canStart ? 'arrow-forward-circle' : 'lock-closed'}
                size={17}
                color={canStart ? '#fff' : textMuted}
              />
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

function InfoRow({ label, value, textMain, textMuted, last }) {
  return (
    <View style={[styles.infoRow, !last && styles.infoRowBorder]}>
      <Text style={[styles.infoLabel, { color: textMuted }]}>{label}:</Text>
      <Text style={[styles.infoValue, { color: textMain }]}>{value}</Text>
    </View>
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
  infoLabel: { fontSize: 13, fontWeight: '600', width: 76 },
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

  // ── Parts dropdown ────────────────────────────────────────────
  partsDropdown: {
    marginLeft: 34, marginBottom: 8, marginTop: 4,
    borderRadius: 12, borderWidth: 1, overflow: 'hidden',
  },
  partsSearchRow: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    borderBottomWidth: 1, paddingHorizontal: 12, paddingVertical: 8,
  },
  partsSearchInput: { flex: 1, fontSize: 13, paddingVertical: 4 },

  selectedBadgeRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 12, paddingVertical: 6,
  },
  selectedBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4,
    borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3,
  },
  selectedBadgeText: { fontSize: 11, fontWeight: '700' },
  clearPartsText: { fontSize: 11, fontWeight: '600' },

  partsList: { maxHeight: 260 },
  partItem: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 12, paddingVertical: 10,
    borderBottomWidth: 1,
  },
  partCheckbox: {
    width: 20, height: 20, borderRadius: 5, borderWidth: 2,
    justifyContent: 'center', alignItems: 'center',
  },
  partItemName: { fontSize: 13, fontWeight: '600' },
  partItemCode: { fontSize: 11, marginTop: 1 },
  partItemUnit: { fontSize: 11, fontWeight: '600' },

  noPartsText: { fontSize: 13, textAlign: 'center', paddingVertical: 16 },

  partsHintRow: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 12, paddingVertical: 8,
  },
  partsHintText: { color: '#F87171', fontSize: 11 },
});
