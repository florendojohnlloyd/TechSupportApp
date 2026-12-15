/**
 * ServiceFeeModal — bottom sheet for selecting service charge type after arrival.
 * 3 options: Service Fee (with amount input) | No Service Fee | Warranty
 * Signature is now collected AFTER mark-as-done, inside ServiceSummarySheet.
 */
import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity, Modal, KeyboardAvoidingView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

const OPTIONS = [
  { key: 'fee',      label: 'Service Fee',   icon: 'cash-outline',             desc: 'Client will be charged' },
  { key: 'no_fee',   label: 'No Service Fee', icon: 'gift-outline',             desc: 'Free of charge' },
  { key: 'warranty', label: 'Warranty',       icon: 'shield-checkmark-outline', desc: 'Covered under warranty' },
];

// Web lets any text into an amount field, and parseFloat('1,500') is 1. Commas or spaces may only group thousands
// ('1,500.50', '1 500'); '1,50' may be a decimal comma, so it is refused, not read as 150. NaN if not a plain number.
// BudgetRequestSheet uses it too.
export const amountOf = (text) => {
  const s = text.trim();
  const n = /^(\d+|[1-9]\d{0,2}(,\d{3})+|[1-9]\d{0,2}(\s\d{3})+)(\.\d*)?$|^\.\d+$/.test(s) ? Number(s.replace(/[,\s]/g, '')) : NaN;
  return Number.isFinite(n) ? n : NaN;
};

export default function ServiceFeeModal({ visible, onConfirm, onCancel }) {
  const { isDark } = useTheme();

  const [selected, setSelected] = useState('fee');
  const [fee, setFee]           = useState('');
  const [feeError, setFeeError] = useState('');

  const bgSheet  = isDark ? '#141F33' : '#FFFFFF';
  const inputBg  = isDark ? '#0D1829' : '#E8F2FF';
  const border   = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)';
  const textMain = isDark ? '#F8FAFC' : '#0F172A';
  const textMuted= isDark ? '#94A3B8' : '#64748B';
  const green    = '#10B981';
  const blue     = '#3B82F6';

  const accentFor = (key) => key === 'fee' ? green : key === 'no_fee' ? blue : '#F59E0B';

  const handleConfirm = () => {
    const amount = amountOf(fee); // never negative, so 0 and up pass as before
    if (selected === 'fee') {
      if (isNaN(amount)) {
        setFeeError('Please enter a valid amount.');
        return;
      }
    }
    setFeeError('');
    const parsedFee = selected === 'fee' ? amount : 0;
    setFee('');
    setSelected('fee');
    onConfirm({ serviceFee: parsedFee, feeType: selected });
  };

  const handleCancel = () => {
    setFee('');
    setFeeError('');
    setSelected('fee');
    onCancel();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleCancel}
    >
      {/* The modal draws edge to edge, so Android doesn't shrink it for the keyboard: lift the sheet here. */}
      <KeyboardAvoidingView behavior="padding" style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: bgSheet }]}>
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            <Text style={[styles.title, { color: textMain }]}>Service Charge</Text>
            <Text style={[styles.subtitle, { color: textMuted }]}>Select the charge type for this visit</Text>
          </View>

          {/* Radio options */}
          {OPTIONS.map(opt => {
            const active = selected === opt.key;
            const accent = accentFor(opt.key);
            return (
              <TouchableOpacity
                key={opt.key}
                style={[
                  styles.optionRow,
                  {
                    borderColor: active ? accent : border,
                    backgroundColor: active
                      ? (isDark ? `${accent}18` : `${accent}12`)
                      : (isDark ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.02)'),
                  },
                ]}
                onPress={() => { setSelected(opt.key); setFeeError(''); }}
                activeOpacity={0.8}
              >
                <View style={[styles.radioOuter, { borderColor: active ? accent : border }]}>
                  {active && <View style={[styles.radioInner, { backgroundColor: accent }]} />}
                </View>
                <View style={[styles.optionIcon, { backgroundColor: `${accent}20` }]}>
                  <Ionicons name={opt.icon} size={20} color={accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.optionLabel, { color: active ? accent : textMain }]}>{opt.label}</Text>
                  <Text style={[styles.optionDesc, { color: textMuted }]}>{opt.desc}</Text>
                </View>
                {active && <Ionicons name="checkmark-circle" size={20} color={accent} />}
              </TouchableOpacity>
            );
          })}

          {/* Fee amount input */}
          {selected === 'fee' && (
            <View style={{ marginTop: 16 }}>
              <Text style={[styles.fieldLabel, { color: textMuted }]}>Amount (₱)</Text>
              <View style={[styles.inputWrap, { backgroundColor: inputBg, borderColor: feeError ? '#F87171' : border }]}>
                <Text style={[styles.currency, { color: green }]}>₱</Text>
                <TextInput
                  value={fee}
                  onChangeText={v => { setFee(v); setFeeError(''); }}
                  placeholder="0.00"
                  placeholderTextColor={textMuted}
                  keyboardType="decimal-pad"
                  style={[styles.feeInput, { color: textMain }]}
                  autoFocus
                />
              </View>
              {!!feeError && (
                <View style={styles.errorRow}>
                  <Ionicons name="alert-circle" size={13} color="#F87171" />
                  <Text style={styles.errorText}>{feeError}</Text>
                </View>
              )}
            </View>
          )}

          {/* Buttons */}
          <View style={styles.btnRow}>
            <TouchableOpacity
              style={[styles.cancelBtn, { borderColor: border }]}
              onPress={handleCancel}
              activeOpacity={0.75}
            >
              <Text style={[styles.cancelBtnText, { color: textMuted }]}>Cancel</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.confirmBtn, { backgroundColor: accentFor(selected) }]}
              onPress={handleConfirm}
              activeOpacity={0.85}
            >
              <Ionicons name="checkmark" size={16} color="#fff" />
              <Text style={styles.confirmBtnText}>Confirm</Text>
            </TouchableOpacity>
          </View>

          <View style={{ height: 28 }} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 12 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(150,150,150,0.4)', alignSelf: 'center', marginBottom: 20 },
  header: { marginBottom: 18 },
  title: { fontSize: 22, fontWeight: '800' },
  subtitle: { fontSize: 13, marginTop: 3 },
  optionRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    borderWidth: 1.5, borderRadius: 14, padding: 14, marginBottom: 10,
  },
  radioOuter: { width: 20, height: 20, borderRadius: 10, borderWidth: 2, justifyContent: 'center', alignItems: 'center' },
  radioInner: { width: 10, height: 10, borderRadius: 5 },
  optionIcon: { width: 40, height: 40, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  optionLabel: { fontSize: 15, fontWeight: '700' },
  optionDesc: { fontSize: 12, marginTop: 1 },
  fieldLabel: { fontSize: 13, fontWeight: '600', marginBottom: 8 },
  inputWrap: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 4, marginBottom: 4 },
  currency: { fontSize: 22, fontWeight: '800', marginRight: 8 },
  feeInput: { flex: 1, fontSize: 28, fontWeight: '700', paddingVertical: 12 },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginBottom: 6 },
  errorText: { color: '#F87171', fontSize: 12, flex: 1 },
  btnRow: { flexDirection: 'row', gap: 12, marginTop: 20 },
  cancelBtn: { paddingVertical: 14, paddingHorizontal: 20, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
  cancelBtnText: { fontSize: 14, fontWeight: '600' },
  confirmBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, paddingVertical: 14 },
  confirmBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
