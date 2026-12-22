/**
 * ArrivalSheet — after On Arrival: the FSE's note and, in the same box under it, the client's signature that the
 * FSE arrived (owner, 2026-12-22: replaces the service fee). The note may be blank; the signature is required.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, Modal, KeyboardAvoidingView, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import SignaturePad from './SignaturePad';

export default function ArrivalSheet({ visible, onConfirm, onCancel }) {
  const { isDark } = useTheme();
  const [note, setNote] = useState('');
  const [signature, setSignature] = useState(null);
  const [padKey, setPadKey] = useState(0); // a new key clears the pad for the next arrival

  const bgSheet = isDark ? '#141F33' : '#FFFFFF';
  const boxBg = isDark ? '#0D1829' : '#F8FAFC';
  const border = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.10)';
  const textMain = isDark ? '#F8FAFC' : '#0F172A';
  const textMuted = isDark ? '#94A3B8' : '#64748B';
  const green = '#10B981';

  const reset = () => { setNote(''); setSignature(null); setPadKey(k => k + 1); };
  const confirm = () => {
    if (!signature) return;
    onConfirm({ arrivalNote: note.trim(), arrivalSignature: signature });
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
            <Text style={[styles.subtitle, { color: textMuted }]}>Add a note, then let the client sign below it</Text>

            <View style={[styles.box, { backgroundColor: boxBg, borderColor: border }]}>
              <Text style={[styles.fieldLabel, { color: textMuted }]}>Notes (optional)</Text>
              <TextInput
                value={note}
                onChangeText={setNote}
                placeholder="e.g. Arrived 9:10, met Juan at the front desk. Printer shows a paper jam."
                placeholderTextColor={textMuted}
                multiline
                maxLength={1000}
                textAlignVertical="top"
                style={[styles.note, { color: textMain }]}
                accessibilityLabel="Arrival notes"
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
