/**
 * ArrivalSheet — after On Arrival: the service charge (fee, no fee or warranty), the FSE's note (SR 2) and, in the same
 * box under it, the client's signature that the FSE arrived (owner, 2026-12-22). The note may be blank; the charge and
 * the signature are required.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, Modal, KeyboardAvoidingView, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import SignaturePad from './SignaturePad';
import { amountOf } from './BudgetRequestSheet';

const CHARGES = [
  { key: 'fee', label: 'Service fee', icon: 'cash-outline' },
  { key: 'no_fee', label: 'No fee', icon: 'gift-outline' },
  { key: 'warranty', label: 'Warranty', icon: 'shield-checkmark-outline' },
];

export default function ArrivalSheet({ visible, onConfirm, onCancel }) {
  const { isDark } = useTheme();
  const [feeType, setFeeType] = useState('fee');
  const [fee, setFee] = useState('');
  const [feeError, setFeeError] = useState('');
  const [note, setNote] = useState('');
  const [signature, setSignature] = useState(null);
  const [padKey, setPadKey] = useState(0); // a new key clears the pad for the next arrival

  const bgSheet = isDark ? '#141F33' : '#FFFFFF';
  const boxBg = isDark ? '#0D1829' : '#F8FAFC';
  const border = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.10)';
  const textMain = isDark ? '#F8FAFC' : '#0F172A';
  const textMuted = isDark ? '#94A3B8' : '#64748B';
  const green = '#10B981';

  const reset = () => { setFeeType('fee'); setFee(''); setFeeError(''); setNote(''); setSignature(null); setPadKey(k => k + 1); };
  const confirm = () => {
    if (!signature) return;
    const amount = feeType === 'fee' ? amountOf(fee) : 0;
    if (isNaN(amount)) { setFeeError('Enter a valid amount, or pick No fee or Warranty.'); return; }
    onConfirm({ serviceFee: amount, feeType, arrivalNote: note.trim(), arrivalSignature: signature });
    reset();
  };
  const cancel = () => { reset(); onCancel(); };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={cancel}>
      {/* The modal draws edge to edge, so Android doesn't shrink it for the keyboard: lift the sheet here. */}
      <KeyboardAvoidingView behavior="padding" style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: bgSheet }]}>
          <View style={styles.handle} />
          {/* Signing must not scroll the sheet: the pad keeps the gesture (SignaturePad) and the sheet scrolls only on a small screen. */}
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text style={[styles.title, { color: textMain }]}>On Arrival</Text>
            <Text style={[styles.subtitle, { color: textMuted }]}>Set the service charge, add a note, then let the client sign</Text>

            <View style={styles.charges} accessibilityRole="radiogroup">
              {CHARGES.map(c => {
                const on = feeType === c.key;
                return (
                  <TouchableOpacity
                    key={c.key}
                    style={[styles.charge, { borderColor: on ? green : border, backgroundColor: on ? `${green}18` : boxBg }]}
                    onPress={() => { setFeeType(c.key); setFeeError(''); }}
                    activeOpacity={0.8}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={c.label}
                  >
                    <Ionicons name={c.icon} size={18} color={on ? green : textMuted} />
                    <Text style={[styles.chargeText, { color: on ? green : textMain }]}>{c.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            {/* No autoFocus: on the web it scrolls the sheet out of the phone frame. */}
            {feeType === 'fee' && (
              <View style={[styles.amountRow, { backgroundColor: boxBg, borderColor: feeError ? '#F87171' : border }]}>
                <Text style={[styles.peso, { color: green }]}>₱</Text>
                <TextInput
                  value={fee}
                  onChangeText={v => { setFee(v); setFeeError(''); }}
                  placeholder="0.00"
                  placeholderTextColor={textMuted}
                  keyboardType="decimal-pad"
                  style={[styles.amount, { color: textMain }]}
                  accessibilityLabel="Service fee amount"
                />
              </View>
            )}
            {!!feeError && <Text style={styles.feeError} accessibilityRole="alert">{feeError}</Text>}

            <View style={[styles.box, { backgroundColor: boxBg, borderColor: border }]}>
              <Text style={[styles.fieldLabel, { color: textMuted }]}>SR 2</Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="Write the service report here…"
                placeholderTextColor={textMuted}
                multiline
                maxLength={1000}
                textAlignVertical="top"
                style={[styles.note, { color: textMain }]}
                accessibilityLabel="SR 2"
              />
              <View style={[styles.divider, { borderColor: border }]} />
              <SignaturePad key={padKey} onChange={setSignature} borderColor={border} mutedColor={textMuted} label="Client signature" />
            </View>

            {/* Kept in the layout once signed (hidden): removing it would move the pad under the client's finger. */}
            <View style={[styles.hintRow, !!signature && { opacity: 0 }]} accessibilityElementsHidden={!!signature} importantForAccessibility={signature ? 'no-hide-descendants' : 'auto'}>
              <Ionicons name="information-circle-outline" size={14} color={textMuted} />
              <Text style={[styles.hint, { color: textMuted }]}>The client's signature is needed to confirm.</Text>
            </View>

            <View style={styles.btnRow}>
              <TouchableOpacity style={[styles.cancelBtn, { borderColor: border }]} onPress={cancel} activeOpacity={0.75}>
                <Text style={[styles.cancelText, { color: textMuted }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmBtn, { backgroundColor: green }, !signature && { opacity: 0.45 }]}
                onPress={confirm}
                disabled={!signature}
                activeOpacity={0.85}
                accessibilityState={{ disabled: !signature }}
              >
                <Ionicons name="checkmark" size={16} color="#fff" />
                <Text style={styles.confirmText}>Confirm</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: { maxHeight: '92%', borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 12 },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(150,150,150,0.4)', alignSelf: 'center', marginBottom: 14 },
  content: { paddingHorizontal: 20, paddingBottom: 28 },
  title: { fontSize: 22, fontWeight: '800' },
  subtitle: { fontSize: 13, marginTop: 3, marginBottom: 16 },
  charges: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  charge: { flex: 1, minHeight: 56, borderWidth: 1.5, borderRadius: 12, alignItems: 'center', justifyContent: 'center', gap: 3 },
  chargeText: { fontSize: 12.5, fontWeight: '700' },
  amountRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12, marginBottom: 10 },
  peso: { fontSize: 18, fontWeight: '800', marginRight: 8 },
  amount: { flex: 1, minWidth: 0, fontSize: 18, fontWeight: '700', paddingVertical: 10 },
  feeError: { color: '#F87171', fontSize: 12, marginTop: -4, marginBottom: 10 },
  box: { borderWidth: 1.5, borderRadius: 16, padding: 12 },
  fieldLabel: { fontSize: 12, fontWeight: '700', marginBottom: 6 },
  note: { minHeight: 90, maxHeight: 160, fontSize: 15, lineHeight: 21, padding: 0 },
  divider: { borderTopWidth: 1, borderStyle: 'dashed', marginVertical: 12 },
  hintRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 10 },
  hint: { fontSize: 12, flex: 1 },
  btnRow: { flexDirection: 'row', gap: 12, marginTop: 18 },
  cancelBtn: { paddingVertical: 14, paddingHorizontal: 20, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
  cancelText: { fontSize: 14, fontWeight: '600' },
  confirmBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, paddingVertical: 14 },
  confirmText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
