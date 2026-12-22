/**
 * BudgetRequestSheet — ES PRINT blurred bottom-sheet for budget requisition.
 * Same visual style as PartsRequestSheet.
 */
import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, Platform,
} from 'react-native';
import { SuccessModal } from './Animated';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useTickets } from '../context/TicketContext';
import BlurBottomSheet from './BlurBottomSheet';
import { PressableScale } from './Animated';

// Web lets any text into an amount field, and parseFloat('1,500') is 1. Commas or spaces may only group thousands
// ('1,500.50', '1 500'); '1,50' may be a decimal comma, so it is refused, not read as 150. NaN if not a plain number.
export const amountOf = (text) => {
  const s = text.trim();
  const n = /^(\d+|[1-9]\d{0,2}(,\d{3})+|[1-9]\d{0,2}(\s\d{3})+)(\.\d*)?$|^\.\d+$/.test(s) ? Number(s.replace(/[,\s]/g, '')) : NaN;
  return Number.isFinite(n) ? n : NaN;
};


const CATEGORIES = [
  { value: 'hardware', label: '🔧 Local Hardware Purchase' },
  { value: 'transport', label: '🚗 Transport & Tolls' },
  { value: 'emergency', label: '🚨 Emergency Repair Fund' },
  { value: 'consumables', label: '🧴 Consumables / Supplies' },
  { value: 'other', label: '📋 Other Field Expense' },
];

export default function BudgetRequestSheet({ visible, ticket, onClose }) {
  const { isDark } = useTheme();
  const { user } = useAuth();
  const { addBudgetRequest } = useTickets();

  const [amount, setAmount] = useState('');
  const [purpose, setPurpose] = useState('');
  const [category, setCategory] = useState('hardware');
  const [showCat, setShowCat] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [successModal, setSuccessModal] = useState({ visible: false, message: '', isWarning: false, warningMsg: '' });

  if (!ticket) return null;

  // ── colours ──────────────────────────────────────────────────
  const cardBg   = isDark ? '#1A2640' : '#E2EAF8';
  const inputBg  = isDark ? '#0D1829' : '#DDEAF8';
  const border   = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
  const textMain = isDark ? '#F8FAFC' : '#0F172A';
  const textMuted= isDark ? '#94A3B8' : '#64748B';
  const emerald  = '#10B981';
  const emeraldTxt = '#34D399';
  const emeraldBg  = isDark ? 'rgba(16,185,129,0.15)' : 'rgba(16,185,129,0.1)';

  const selectedCatLabel = CATEGORIES.find(c => c.value === category)?.label ?? '';

  const submit = () => {
    const value = amountOf(amount);
    if (!(value > 0)) { // NaN fails too
      setSuccessModal({ visible: true, message: '', isWarning: true, warningMsg: 'Please enter a valid amount.' });
      return;
    }
    if (!purpose.trim()) {
      setSuccessModal({ visible: true, message: '', isWarning: true, warningMsg: 'Please describe the purpose.' });
      return;
    }
    setSubmitting(true);
    const req = {
      id: `br_${Date.now()}`,
      requestingOfficer: user.name,
      clientName: ticket.clientName,
      purpose: purpose.trim(),
      amount: value,
      category,
      requestedBy: user.name,
      requestedAt: new Date().toISOString(),
      status: 'PENDING',
    };
    addBudgetRequest(ticket.id, req);
    setSubmitting(false);
    const submittedAmount = value.toFixed(2);
    setAmount(''); setPurpose(''); setCategory('hardware');
    onClose();
    setSuccessModal({
      visible: true,
      message: `₱${submittedAmount} has been submitted for manager approval.`,
    });
  };

  return (
    <>
    <BlurBottomSheet visible={visible} onClose={onClose} maxHeight={0.90}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 5 }}>
            <View style={[styles.badge, { backgroundColor: emeraldBg, borderColor: 'rgba(16,185,129,0.35)' }]}>
              <Text style={[styles.badgeText, { color: emeraldTxt }]}>MANAGER APPROVAL</Text>
            </View>
            <Text style={[styles.title, { color: textMain }]}>Requisition of Budget</Text>
            <Text style={[styles.subtitle, { color: textMuted }]}>Fast-track field expense request</Text>
          </View>
          <TouchableOpacity
            onPress={onClose}
            style={[styles.closeBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.07)' }]}
          >
            <Ionicons name="close" size={18} color={textMuted} />
          </TouchableOpacity>
        </View>

        {/* Assigned Work Order card (emerald left border) */}
        <View style={[styles.woCard, { backgroundColor: cardBg, borderColor: 'rgba(16,185,129,0.45)' }]}>
          <Text style={[styles.cardTitle, { color: emeraldTxt }]}>ASSIGNED WORK ORDER</Text>
          <InfoRow label="Ticket" value={`${ticket.ticketNo} • ${ticket.clientName}`} textMain={textMain} textMuted={textMuted} />
          <InfoRow label="Site" value={ticket.clientAddress || ticket.clientName} textMain={textMain} textMuted={textMuted} last />
        </View>

        {/* Amount */}
        <Text style={[styles.fieldLabel, { color: textMain }]}>Amount Requested (₱)</Text>
        <View style={[styles.inputBox, { backgroundColor: inputBg, borderColor: border }]}>
          <Text style={[styles.currencyPrefix, { color: emeraldTxt }]}>₱</Text>
          <TextInput
            value={amount}
            onChangeText={setAmount}
            placeholder="0.00"
            placeholderTextColor={textMuted}
            keyboardType="decimal-pad"
            style={[styles.input, { color: textMain }]}
          />
        </View>

        {/* Category dropdown */}
        <Text style={[styles.fieldLabel, { color: textMain }]}>Expense Category</Text>
        <TouchableOpacity
          onPress={() => setShowCat(v => !v)}
          style={[styles.dropdown, { backgroundColor: cardBg, borderColor: border }]}
          activeOpacity={0.8}
        >
          <Text style={[styles.dropdownText, { color: textMain }]} numberOfLines={1}>{selectedCatLabel}</Text>
          <Ionicons name={showCat ? 'chevron-up' : 'chevron-down'} size={16} color={textMuted} />
        </TouchableOpacity>
        {showCat && (
          <View style={[styles.dropdownMenu, { backgroundColor: cardBg, borderColor: border }]}>
            {CATEGORIES.map(c => (
              <TouchableOpacity
                key={c.value}
                onPress={() => { setCategory(c.value); setShowCat(false); }}
                style={[styles.dropdownItem, category === c.value && { backgroundColor: emeraldBg }]}
              >
                <Text style={[
                  styles.dropdownItemText, { color: textMain },
                  category === c.value && { color: emeraldTxt, fontWeight: '700' },
                ]}>
                  {c.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Purpose */}
        <Text style={[styles.fieldLabel, { color: textMain }]}>Purpose / Justification</Text>
        <View style={[styles.inputBox, styles.textareaBox, { backgroundColor: inputBg, borderColor: border }]}>
          <TextInput
            value={purpose}
            onChangeText={setPurpose}
            placeholder="Describe what this budget will be used for..."
            placeholderTextColor={textMuted}
            multiline
            style={[styles.input, styles.textarea, { color: textMain }]}
          />
        </View>

        {/* Requesting Officer (read-only) */}
        <Text style={[styles.fieldLabel, { color: textMain }]}>Requesting Officer</Text>
        <View style={[styles.inputBox, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)', borderColor: border }]}>
          <Ionicons name="person-outline" size={16} color={textMuted} style={{ marginRight: 8 }} />
          <Text style={[styles.readonlyText, { color: textMuted }]}>{user?.name}</Text>
        </View>

        {/* Note */}
        <View style={[styles.noteBox, { backgroundColor: emeraldBg, borderColor: 'rgba(16,185,129,0.3)' }]}>
          <Ionicons name="information-circle-outline" size={16} color={emeraldTxt} />
          <Text style={[styles.noteText, { color: emeraldTxt }]}>
            Requests under ₱5,000 are fast-track approved under field limit.
          </Text>
        </View>

        {/* Submit */}
        <PressableScale
          style={[styles.submitBtn, { backgroundColor: emerald }, submitting && { opacity: 0.7 }]}
          onPress={submit}
          disabled={submitting}
        >
          <Text style={styles.submitBtnText}>Submit Budget Request</Text>
        </PressableScale>

        <View style={{ height: 32 }} />
      </ScrollView>
    </BlurBottomSheet>

    {/* Web stacks modals in mount order: mounted with the page, the warning opened behind the sheet and took its focus. */}
    {(Platform.OS !== 'web' || successModal.visible) && (
      <SuccessModal
        visible={successModal.visible}
        title={successModal.isWarning ? 'Required' : 'Budget Submitted'}
        message={successModal.isWarning ? successModal.warningMsg : `Budget request of ${successModal.message}`}
        onClose={() => setSuccessModal({ visible: false, message: '', isWarning: false, warningMsg: '' })}
        variant={successModal.isWarning ? 'warning' : 'success'}
      />
    )}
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
  fieldLabel: { fontSize: 14, fontWeight: '700', marginBottom: 8, marginTop: 12 },
  inputBox: { flexDirection: 'row', alignItems: 'center', borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 2, marginBottom: 4 },
  textareaBox: { alignItems: 'flex-start', paddingVertical: 10 },
  currencyPrefix: { fontSize: 18, fontWeight: '700', marginRight: 6 },
  input: { flex: 1, fontSize: 15, paddingVertical: 12 },
  textarea: { minHeight: 80, textAlignVertical: 'top', paddingVertical: 0 },
  readonlyText: { fontSize: 14, paddingVertical: 12 },
  dropdown: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 14, gap: 8, marginBottom: 4 },
  dropdownText: { fontSize: 13, flex: 1 },
  dropdownMenu: { borderRadius: 12, borderWidth: 1, overflow: 'hidden', marginBottom: 4, zIndex: 99 },
  dropdownItem: { paddingHorizontal: 14, paddingVertical: 12 },
  dropdownItemText: { fontSize: 13 },
  noteBox: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderRadius: 10, borderWidth: 1, padding: 12, marginTop: 12 },
  noteText: { fontSize: 12, flex: 1, lineHeight: 17 },
  submitBtn: { borderRadius: 14, paddingVertical: 17, alignItems: 'center', marginTop: 16 },
  submitBtnText: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 0.3 },
});
