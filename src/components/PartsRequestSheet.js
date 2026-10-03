/**
 * PartsRequestSheet — ES PRINT parts requisition bottom sheet.
 * Searchable dropdown list of parts, add multiple, submit.
 */
import React, { useState, useMemo, useCallback, useRef } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, FlatList,
} from 'react-native';
import { SuccessModal } from './Animated';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useTickets } from '../context/TicketContext';
import BlurBottomSheet from './BlurBottomSheet';
import { PressableScale } from './Animated';

// ── Parts catalog (will be replaced by NetSuite API in the future) ──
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

// ── Stable search input — never loses focus on parent re-render ──
const StableSearchInput = React.memo(function StableSearchInput({ value, onChangeText, onFocus, placeholder, placeholderTextColor, style }) {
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

export default function PartsRequestSheet({ visible, ticket, onClose }) {
  const { isDark } = useTheme();
  const { user } = useAuth();
  const { addPartsRequest } = useTickets();

  const [search, setSearch] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedParts, setSelectedParts] = useState([]); // [{ name, qty, usedOnSite }]
  const [submitting, setSubmitting] = useState(false);
  const [successModal, setSuccessModal] = useState({ visible: false, message: '', isWarning: false });

  // colours
  const sheetBg  = isDark ? '#141F33' : '#F0F4FF';
  const cardBg   = isDark ? '#1A2640' : '#E2EAF8';
  const inputBg  = isDark ? '#0D1829' : '#DDEAF8';
  const border   = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
  const textMain = isDark ? '#F8FAFC' : '#0F172A';
  const textMuted= isDark ? '#94A3B8' : '#64748B';
  const blue     = '#3B82F6';
  const blueTxt  = '#60A5FA';
  const blueBg   = isDark ? 'rgba(59,130,246,0.15)' : 'rgba(59,130,246,0.1)';
  const dropBg   = isDark ? '#0F1D30' : '#E8F0FC';

  // Filtered list based on search
  const filtered = useMemo(() => {
    if (!search.trim()) return PARTS_LIST.slice(0, 30);
    return PARTS_LIST.filter(p =>
      p.toLowerCase().includes(search.toLowerCase())
    ).slice(0, 40);
  }, [search]);

  const addPart = useCallback((name) => {
    setSelectedParts(prev => {
      const existing = prev.find(p => p.name === name);
      if (existing) return prev.map(p => p.name === name ? { ...p, qty: p.qty + 1 } : p);
      return [...prev, { name, qty: 1, usedOnSite: false }];
    });
    setSearch('');
    setShowDropdown(false);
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

  const toggleUsed = useCallback((name) => {
    setSelectedParts(prev => prev.map(p =>
      p.name === name ? { ...p, usedOnSite: !p.usedOnSite } : p
    ));
  }, []);

  const reset = useCallback(() => {
    setSearch('');
    setShowDropdown(false);
    setSelectedParts([]);
    setSubmitting(false);
    setSuccessModal({ visible: false, message: '', isWarning: false });
  }, []);

  const handleSearchChange = useCallback((v) => {
    setSearch(v);
    setShowDropdown(true);
  }, []);

  const handleSearchFocus = useCallback(() => {
    setShowDropdown(true);
  }, []);

  const handleSearchClear = useCallback(() => {
    setSearch('');
    setShowDropdown(true);
  }, []);

  const closeDropdown = useCallback(() => setShowDropdown(false), []);

  // ── Early return AFTER all hooks ─────────────────────────────
  if (!ticket) return null;

  // Flatten all previously submitted parts for reference
  const existingParts = (ticket.partsRequests || []).flatMap(r => r.parts || []);

  const submit = () => {
    if (selectedParts.length === 0) {
      setSuccessModal({ visible: true, message: '', isWarning: true });
      return;
    }
    setSubmitting(true);
    const req = {
      id: `pr_${Date.now()}`,
      parts: selectedParts.map(p => ({ code: p.name, name: p.name, qty: p.qty, usedOnSite: p.usedOnSite })),
      reason: '',
      requestedBy: user.name,
      requestedAt: new Date().toISOString(),
      status: 'PENDING',
    };
    addPartsRequest(ticket.id, req);
    setSubmitting(false);
    const names = selectedParts.map(p => `${p.name} x${p.qty}`).join('\n');
    setSearch('');
    setShowDropdown(false);
    setSelectedParts([]);
    onClose();
    setSuccessModal({ visible: true, message: names });
  };

  return (
    <>
    <BlurBottomSheet visible={visible} onClose={() => { reset(); onClose(); }} maxHeight={0.92}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        nestedScrollEnabled
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 5 }}>
            <View style={[styles.badge, { backgroundColor: blueBg, borderColor: 'rgba(59,130,246,0.35)' }]}>
              <Text style={[styles.badgeText, { color: blueTxt }]}>VAN & SITE INVENTORY</Text>
            </View>
            <Text style={[styles.title, { color: textMain }]}>Requisition of Parts</Text>
            <Text style={[styles.subtitle, { color: textMuted }]}>Dispatched via Central Parts Depot</Text>
          </View>
          <TouchableOpacity
            onPress={() => { reset(); onClose(); }}
            style={[styles.closeBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.07)' }]}
          >
            <Ionicons name="close" size={18} color={textMuted} />
          </TouchableOpacity>
        </View>

        {/* Work Order */}
        <View style={[styles.woCard, { backgroundColor: cardBg, borderColor: 'rgba(59,130,246,0.45)' }]}>
          <Text style={[styles.cardTitle, { color: blueTxt }]}>ASSIGNED WORK ORDER</Text>
          <InfoRow label="Ticket" value={`${ticket.ticketNo} • ${ticket.clientName}`} textMain={textMain} textMuted={textMuted} />
          <InfoRow label="Site"   value={ticket.clientAddress || ticket.clientName}   textMain={textMain} textMuted={textMuted} last />
        </View>

        {/* Previous Pending Requests */}
        {(ticket.partsRequests || []).length > 0 && (
          <>
            <Text style={[styles.fieldLabel, { color: textMain }]}>
              Pending Requests ({ticket.partsRequests.length})
            </Text>
            <View style={[styles.partsCard, { backgroundColor: cardBg, borderColor: 'rgba(245,158,11,0.4)', marginBottom: 16 }]}>
              {ticket.partsRequests.map((req, ri) => (
                <View key={req.id}>
                  {req.parts.map((p, pi) => (
                    <View
                      key={p.code || p.name}
                      style={[
                        styles.partRow,
                        (ri < ticket.partsRequests.length - 1 || pi < req.parts.length - 1) && {
                          borderBottomWidth: 1, borderBottomColor: border,
                        },
                      ]}
                    >
                      <Ionicons name="time-outline" size={15} color="#F59E0B" style={{ marginRight: 2 }} />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.partName, { color: textMain }]} numberOfLines={2}>{p.name}</Text>
                        <Text style={{ fontSize: 11, color: textMuted }}>
                          {req.requestedBy} · qty {p.qty}
                        </Text>
                      </View>
                      <View style={[styles.pendingPill, { backgroundColor: 'rgba(245,158,11,0.15)', borderColor: 'rgba(245,158,11,0.35)' }]}>
                        <Text style={[styles.pendingPillText, { color: '#F59E0B' }]}>{req.status}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </>
        )}

        {/* Search / Dropdown */}
        <Text style={[styles.fieldLabel, { color: textMain }]}>Search Part Name</Text>
        <View style={{ zIndex: 99 }}>
          <View style={[styles.searchBox, { backgroundColor: inputBg, borderColor: showDropdown ? blue : border }]}>
            <Ionicons name="search-outline" size={18} color={textMuted} />
            <StableSearchInput
              value={search}
              onChangeText={handleSearchChange}
              onFocus={handleSearchFocus}
              placeholder="Type to search parts..."
              placeholderTextColor={textMuted}
              style={[styles.searchInput, { color: textMain }]}
            />
            {search.length > 0 && (
              <TouchableOpacity onPress={handleSearchClear}>
                <Ionicons name="close-circle" size={18} color={textMuted} />
              </TouchableOpacity>
            )}
          </View>

          {/* Dropdown list */}
          {showDropdown && (
            <View style={[styles.dropdown, { backgroundColor: dropBg, borderColor: border }]}>
              <ScrollView nestedScrollEnabled style={{ maxHeight: 220 }} keyboardShouldPersistTaps="handled">
                {filtered.length === 0 ? (
                  <Text style={[styles.noResult, { color: textMuted }]}>No parts found</Text>
                ) : filtered.map((part, i) => {
                  const alreadyAdded = selectedParts.some(p => p.name === part);
                  const alreadyRequested = existingParts.some(p => p.name === part);
                  return (
                    <TouchableOpacity
                      key={i}
                      style={[
                        styles.dropdownItem,
                        { borderBottomColor: border },
                        alreadyAdded && { backgroundColor: blueBg },
                        alreadyRequested && !alreadyAdded && { backgroundColor: isDark ? 'rgba(245,158,11,0.10)' : 'rgba(245,158,11,0.07)' },
                      ]}
                      onPress={() => addPart(part)}
                      activeOpacity={0.75}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.dropdownItemText, {
                          color: alreadyAdded ? blueTxt : alreadyRequested ? '#F59E0B' : textMain,
                        }]} numberOfLines={1}>
                          {part}
                        </Text>
                        {alreadyRequested && (
                          <Text style={{ fontSize: 10, color: '#F59E0B', fontWeight: '600', marginTop: 1 }}>
                            Already in pending request
                          </Text>
                        )}
                      </View>
                      {alreadyAdded
                        ? <Ionicons name="checkmark-circle" size={16} color={blueTxt} />
                        : alreadyRequested
                          ? <Ionicons name="time-outline" size={16} color="#F59E0B" />
                          : <Ionicons name="add-circle-outline" size={16} color={textMuted} />
                      }
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
              <TouchableOpacity
                style={[styles.closeDropdown, { borderTopColor: border }]}
                onPress={closeDropdown}
              >
                <Text style={[styles.closeDropdownText, { color: textMuted }]}>Close</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Parts Added List */}
        {selectedParts.length > 0 && (
          <>
            <Text style={[styles.fieldLabel, { color: textMain, marginTop: 20 }]}>
              Parts Added ({selectedParts.length})
            </Text>
            <View style={[styles.partsCard, { backgroundColor: cardBg, borderColor: border }]}>
              {selectedParts.map((part, i) => (
                <View
                  key={part.name}
                  style={[
                    styles.partRow,
                    i < selectedParts.length - 1 && { borderBottomWidth: 1, borderBottomColor: border },
                  ]}
                >
                  {/* Part name */}
                  <View style={{ flex: 1, marginRight: 8 }}>
                    <Text style={[styles.partName, { color: textMain }]} numberOfLines={2}>
                      {part.name}
                    </Text>
                  </View>

                  {/* Qty stepper */}
                  <View style={[styles.stepper, { backgroundColor: inputBg, borderColor: border }]}>
                    <TouchableOpacity onPress={() => updateQty(part.name, -1)} style={styles.stepBtn} activeOpacity={0.7}>
                      <Text style={[styles.stepBtnText, { color: blueTxt }]}>−</Text>
                    </TouchableOpacity>
                    <Text style={[styles.qtyText, { color: textMain }]}>{part.qty}</Text>
                    <TouchableOpacity onPress={() => updateQty(part.name, 1)} style={styles.stepBtn} activeOpacity={0.7}>
                      <Text style={[styles.stepBtnText, { color: blueTxt }]}>+</Text>
                    </TouchableOpacity>
                  </View>

                  {/* Remove */}
                  <TouchableOpacity onPress={() => removePart(part.name)} style={styles.removeBtn} activeOpacity={0.75}>
                    <Ionicons name="trash-outline" size={16} color="#F87171" />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </>
        )}

        {/* Submit */}
        <PressableScale
          style={[styles.submitBtn, (submitting || selectedParts.length === 0) && { opacity: 0.5 }]}
          onPress={submit}
          disabled={submitting || selectedParts.length === 0}
        >
          <Ionicons name="send-outline" size={18} color="#fff" />
          <Text style={styles.submitBtnText}>
            {selectedParts.length === 0
              ? 'Add Parts to Submit'
              : `Submit ${selectedParts.length} Part${selectedParts.length > 1 ? 's' : ''}`}
          </Text>
        </PressableScale>

        <View style={{ height: 32 }} />
      </ScrollView>
    </BlurBottomSheet>

    <SuccessModal
      visible={successModal.visible}
      title={successModal.isWarning ? 'Required' : 'Parts Submitted'}
      message={successModal.isWarning ? 'Please add at least one part.' : `Parts requisition submitted:\n${successModal.message}`}
      onClose={() => setSuccessModal({ visible: false, message: '', isWarning: false })}
      variant={successModal.isWarning ? 'warning' : 'success'}
    />
    </>
  );
}

function InfoRow({ label, value, textMain, textMuted, last }) {
  return (
    <View style={[styles.infoRow, !last && { borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' }]}>
      <Text style={[styles.infoLabel, { color: textMuted }]}>{label}:</Text>
      <Text style={[styles.infoValue, { color: textMain }]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 20 },

  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 16, gap: 12 },
  badge: { alignSelf: 'flex-start', borderWidth: 1, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7 },
  title: { fontSize: 22, fontWeight: '800' },
  subtitle: { fontSize: 12, fontStyle: 'italic' },
  closeBtn: { width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center', marginTop: 2 },

  woCard: { borderRadius: 12, padding: 14, marginBottom: 16, borderWidth: 1, borderLeftWidth: 3 },
  cardTitle: { fontSize: 11, fontWeight: '800', letterSpacing: 0.7, marginBottom: 10 },
  infoRow: { flexDirection: 'row', gap: 8, paddingVertical: 6, alignItems: 'flex-start' },
  infoLabel: { fontSize: 13, fontWeight: '600', width: 52 },
  infoValue: { fontSize: 13, flex: 1, lineHeight: 18 },

  fieldLabel: { fontSize: 14, fontWeight: '700', marginBottom: 8 },

  searchBox: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, borderWidth: 1.5, paddingHorizontal: 14, paddingVertical: 2 },
  searchInput: { flex: 1, fontSize: 15, paddingVertical: 12 },

  dropdown: { borderRadius: 12, borderWidth: 1, marginTop: 4, overflow: 'hidden' },
  dropdownItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 13, borderBottomWidth: 1 },
  dropdownItemText: { fontSize: 13, flex: 1, marginRight: 8 },
  noResult: { padding: 16, textAlign: 'center', fontSize: 13 },
  closeDropdown: { paddingVertical: 12, alignItems: 'center', borderTopWidth: 1 },
  closeDropdownText: { fontSize: 13, fontWeight: '600' },

  partsCard: { borderRadius: 12, borderWidth: 1, overflow: 'hidden', marginBottom: 4 },
  partRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12, gap: 8 },
  partName: { fontSize: 13, fontWeight: '600', lineHeight: 18 },

  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 10, borderWidth: 1, overflow: 'hidden' },
  stepBtn: { width: 34, height: 36, justifyContent: 'center', alignItems: 'center' },
  stepBtnText: { fontSize: 20, fontWeight: '700', lineHeight: 24 },
  qtyText: { width: 30, textAlign: 'center', fontSize: 15, fontWeight: '800' },

  removeBtn: { width: 32, height: 32, justifyContent: 'center', alignItems: 'center' },

  pendingPill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999, borderWidth: 1, alignSelf: 'flex-start' },
  pendingPillText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.4 },

  submitBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#3B82F6', borderRadius: 14, paddingVertical: 17, marginTop: 16 },
  submitBtnText: { color: '#fff', fontSize: 15, fontWeight: '800', letterSpacing: 0.3 },
});
