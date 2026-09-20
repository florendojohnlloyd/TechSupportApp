/**
 * PartsRequestSheet — ES PRINT blurred bottom-sheet for parts requisition.
 * Matches mock: VAN & SITE INVENTORY badge, Assigned Work Order card,
 * part name input + quick pills, qty stepper, urgency picker,
 * delivery radio group, Submit button.
 */
import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useTickets } from '../context/TicketContext';
import BlurBottomSheet from './BlurBottomSheet';
import { PressableScale } from './Animated';

const QUICK_PARTS = [
  'Pressure Transducer #PT-90',
  'O-Ring Kit #SK-40',
  '24V Contactor',
  'Synthetic Oil 5L',
];

const URGENCY_OPTIONS = [
  { value: 'same_day', label: '⚡ Same-Day Courier (2-3 hrs)' },
  { value: 'emergency', label: '🚨 Emergency Line-Down' },
  { value: 'standard', label: '📦 Standard (Tomorrow AM)' },
];

const DELIVERY_OPTIONS = [
  { value: 'site', label: '📍 Direct to Site' },
  { value: 'van', label: '🚐 Van #V-204 Restock' },
  { value: 'depot', label: '🏢 Branch Pickup' },
];

export default function PartsRequestSheet({ visible, ticket, onClose }) {
  const { isDark } = useTheme();
  const { user } = useAuth();
  const { addPartsRequest } = useTickets();

  const [partName, setPartName] = useState('');
  const [qty, setQty] = useState(1);
  const [urgency, setUrgency] = useState('same_day');
  const [showUrgency, setShowUrgency] = useState(false);
  const [delivery, setDelivery] = useState('site');
  const [submitting, setSubmitting] = useState(false);

  if (!ticket) return null;

  // ── colours ──────────────────────────────────────────────────
  const sheetBg = isDark ? '#141F33' : '#F0F4FF';
  const cardBg  = isDark ? '#1A2640' : '#E2EAF8';
  const inputBg = isDark ? '#0D1829' : '#DDEAF8';
  const border  = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
  const textMain= isDark ? '#F8FAFC' : '#0F172A';
  const textMuted = isDark ? '#94A3B8' : '#64748B';
  const blue    = '#3B82F6';
  const blueTxt = '#60A5FA';
  const blueBg  = isDark ? 'rgba(59,130,246,0.15)' : 'rgba(59,130,246,0.1)';
  const radioOff= isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.12)';

  const selectedUrgencyLabel = URGENCY_OPTIONS.find(o => o.value === urgency)?.label ?? '';

  const submit = () => {
    if (!partName.trim()) { Alert.alert('Required', 'Please enter a part name or SKU.'); return; }
    setSubmitting(true);
    const req = {
      id: `pr_${Date.now()}`,
      parts: [{ code: partName.trim(), name: partName.trim(), qty }],
      reason: `Urgency: ${urgency}, Delivery: ${delivery}`,
      requestedBy: user.name,
      requestedAt: new Date().toISOString(),
      status: 'PENDING',
    };
    addPartsRequest(ticket.id, req);
    setSubmitting(false);
    setPartName(''); setQty(1); setUrgency('same_day'); setDelivery('site');
    onClose();
    Alert.alert('✅ Submitted', `Parts requisition for "${req.parts[0].name}" has been submitted.`);
  };

  return (
    <BlurBottomSheet visible={visible} onClose={onClose} maxHeight={0.92}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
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
          <TouchableOpacity onPress={onClose} style={[styles.closeBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.07)' }]}>
            <Ionicons name="close" size={18} color={textMuted} />
          </TouchableOpacity>
        </View>

        {/* Assigned Work Order card (blue left border) */}
        <View style={[styles.woCard, { backgroundColor: cardBg, borderColor: 'rgba(59,130,246,0.45)' }]}>
          <Text style={[styles.cardTitle, { color: blueTxt }]}>ASSIGNED WORK ORDER</Text>
          <InfoRow label="Ticket" value={`${ticket.ticketNo} • ${ticket.clientName}`} textMain={textMain} textMuted={textMuted} />
          <InfoRow label="Site" value={ticket.clientAddress || ticket.clientName} textMain={textMain} textMuted={textMuted} last />
        </View>

        {/* Part Name / SKU */}
        <Text style={[styles.fieldLabel, { color: textMain }]}>Part Name / Item SKU</Text>
        <View style={[styles.inputBox, { backgroundColor: inputBg, borderColor: border }]}>
          <TextInput
            value={partName}
            onChangeText={setPartName}
            placeholder="e.g. Pressure Transducer #PT-90"
            placeholderTextColor={textMuted}
            style={[styles.input, { color: textMain }]}
          />
        </View>

        {/* Quick pills */}
        <View style={styles.pillsRow}>
          {QUICK_PARTS.map(p => (
            <TouchableOpacity
              key={p}
              onPress={() => setPartName(p)}
              style={[styles.quickPill, { backgroundColor: cardBg, borderColor: border }]}
              activeOpacity={0.75}
            >
              <Text style={[styles.quickPillText, { color: textMuted }]} numberOfLines={1}>{p}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Quantity + Urgency row */}
        <View style={styles.twoCol}>
          {/* Quantity stepper */}
          <View style={{ flex: 1 }}>
            <Text style={[styles.fieldLabel, { color: textMain }]}>Quantity</Text>
            <View style={[styles.stepper, { backgroundColor: cardBg, borderColor: border }]}>
              <TouchableOpacity onPress={() => setQty(q => Math.max(1, q - 1))} style={styles.stepBtn} activeOpacity={0.7}>
                <Text style={[styles.stepBtnText, { color: blueTxt }]}>−</Text>
              </TouchableOpacity>
              <Text style={[styles.qtyText, { color: textMain }]}>{qty}</Text>
              <TouchableOpacity onPress={() => setQty(q => q + 1)} style={styles.stepBtn} activeOpacity={0.7}>
                <Text style={[styles.stepBtnText, { color: blueTxt }]}>+</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Urgency dropdown */}
          <View style={{ flex: 1.4 }}>
            <Text style={[styles.fieldLabel, { color: textMain }]}>Urgency</Text>
            <TouchableOpacity
              onPress={() => setShowUrgency(v => !v)}
              style={[styles.dropdown, { backgroundColor: cardBg, borderColor: border }]}
              activeOpacity={0.8}
            >
              <Text style={[styles.dropdownText, { color: textMain }]} numberOfLines={1}>{selectedUrgencyLabel}</Text>
              <Ionicons name={showUrgency ? 'chevron-up' : 'chevron-down'} size={16} color={textMuted} />
            </TouchableOpacity>
            {showUrgency && (
              <View style={[styles.dropdownMenu, { backgroundColor: cardBg, borderColor: border }]}>
                {URGENCY_OPTIONS.map(o => (
                  <TouchableOpacity
                    key={o.value}
                    onPress={() => { setUrgency(o.value); setShowUrgency(false); }}
                    style={[styles.dropdownItem, urgency === o.value && { backgroundColor: blueBg }]}
                  >
                    <Text style={[styles.dropdownItemText, { color: textMain }, urgency === o.value && { color: blueTxt, fontWeight: '700' }]}>{o.label}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        </View>

        {/* Delivery Destination */}
        <Text style={[styles.fieldLabel, { color: textMain, marginTop: 4 }]}>Delivery Destination</Text>
        {DELIVERY_OPTIONS.map(o => {
          const active = delivery === o.value;
          return (
            <TouchableOpacity
              key={o.value}
              onPress={() => setDelivery(o.value)}
              style={[
                styles.radioRow,
                {
                  backgroundColor: active ? (isDark ? 'rgba(59,130,246,0.12)' : 'rgba(59,130,246,0.08)') : cardBg,
                  borderColor: active ? 'rgba(59,130,246,0.5)' : border,
                },
              ]}
              activeOpacity={0.75}
            >
              <View style={[styles.radioCircle, { borderColor: active ? blue : radioOff }]}>
                {active && <View style={styles.radioDot} />}
              </View>
              <Text style={[styles.radioText, { color: active ? textMain : textMuted, fontWeight: active ? '600' : '400' }]}>{o.label}</Text>
            </TouchableOpacity>
          );
        })}

        {/* Submit */}
        <PressableScale
          style={[styles.submitBtn, submitting && { opacity: 0.7 }]}
          onPress={submit}
          disabled={submitting}
        >
          <Text style={styles.submitBtnText}>Submit Parts Requisition</Text>
        </PressableScale>

        <View style={{ height: 32 }} />
      </ScrollView>
    </BlurBottomSheet>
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
  fieldLabel: { fontSize: 14, fontWeight: '700', marginBottom: 8, marginTop: 12 },
  inputBox: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 16, paddingVertical: 2, marginBottom: 10 },
  input: { fontSize: 15, paddingVertical: 12 },
  pillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  quickPill: { borderRadius: 999, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 7 },
  quickPillText: { fontSize: 12, fontWeight: '500' },
  twoCol: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', marginTop: 4 },
  stepper: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  stepBtn: { width: 42, height: 48, justifyContent: 'center', alignItems: 'center' },
  stepBtnText: { fontSize: 22, fontWeight: '700', lineHeight: 26 },
  qtyText: { flex: 1, textAlign: 'center', fontSize: 18, fontWeight: '800' },
  dropdown: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 12, borderWidth: 1, paddingHorizontal: 12, paddingVertical: 13, gap: 8 },
  dropdownText: { fontSize: 13, flex: 1 },
  dropdownMenu: { position: 'absolute', top: 52, left: 0, right: 0, zIndex: 99, borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  dropdownItem: { paddingHorizontal: 14, paddingVertical: 12 },
  dropdownItemText: { fontSize: 13 },
  radioRow: { flexDirection: 'row', alignItems: 'center', gap: 14, borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 14, marginBottom: 10 },
  radioCircle: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, justifyContent: 'center', alignItems: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#3B82F6' },
  radioText: { fontSize: 14 },
  submitBtn: { backgroundColor: '#3B82F6', borderRadius: 14, paddingVertical: 17, alignItems: 'center', marginTop: 16 },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 0.3 },
});
