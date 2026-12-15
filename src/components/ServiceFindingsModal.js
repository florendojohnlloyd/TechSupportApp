/**
 * ServiceFindingsModal — Fill-up form shown before Mark as Done.
 * Fields:
 *   • Diagnostic Done     — text input (required)
 *   • Action              — multiline text (required), kept as serviceFindings
 *   • Recommendation      — multiline text (optional)
 *
 * On submit, calls onConfirm({ diagnosticDone, serviceFindings, recommendation })
 */
import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  Modal, ScrollView, KeyboardAvoidingView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

export default function ServiceFindingsModal({ visible, onConfirm, onCancel }) {
  const { isDark } = useTheme();

  const [diagnosticDone, setDiagnosticDone] = useState('');
  const [serviceFindings, setServiceFindings] = useState('');
  const [recommendation, setRecommendation]   = useState('');
  const [diagError,     setDiagError]         = useState('');
  const [findingsError, setFindingsError]     = useState('');

  const bgSheet  = isDark ? '#141F33' : '#FFFFFF';
  const inputBg  = isDark ? '#0D1829' : '#F8FAFC';
  const border   = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)';
  const textMain = isDark ? '#F8FAFC' : '#0F172A';
  const textMuted= isDark ? '#94A3B8' : '#64748B';
  const green    = '#10B981';
  const blue     = '#3B82F6';

  const reset = () => {
    setDiagnosticDone('');
    setServiceFindings('');
    setRecommendation('');
    setDiagError('');
    setFindingsError('');
  };

  const handleConfirm = () => {
    let valid = true;
    if (!diagnosticDone.trim()) { setDiagError('Diagnostic Done is required.'); valid = false; }
    if (!serviceFindings.trim()) { setFindingsError('Action is required.'); valid = false; }
    if (!valid) return;

    const data = {
      diagnosticDone: diagnosticDone.trim(),
      serviceFindings: serviceFindings.trim(),
      recommendation: recommendation.trim(),
    };
    reset();
    onConfirm(data);
  };

  // Cancel and X clear the form; Escape (web) and Android back only hide it, so the typing is kept.
  const handleCancel = () => { reset(); onCancel(); };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      {/* The modal draws edge to edge, so Android doesn't shrink it for the keyboard: lift the sheet here. */}
      <KeyboardAvoidingView behavior="padding" style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: bgSheet }]}>
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            <View style={[styles.iconWrap, { backgroundColor: 'rgba(16,185,129,0.12)' }]}>
              <Ionicons name="document-text-outline" size={22} color={green} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.title, { color: textMain }]}>Service Findings</Text>
              <Text style={[styles.subtitle, { color: textMuted }]}>Fill in before marking as done</Text>
            </View>
            <TouchableOpacity
              onPress={handleCancel}
              style={[styles.closeBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }]}
            >
              <Ionicons name="close" size={18} color={textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 8 }}>

            {/* ── 1. Diagnostic Done (text input, required) ── */}
            <Field
              icon="pulse-outline" iconColor="#6366F1"
              label="Diagnostic Done" required
              value={diagnosticDone}
              onChangeText={v => { setDiagnosticDone(v); setDiagError(''); }}
              placeholder="Describe the diagnostic performed..."
              error={diagError}
              inputBg={inputBg} border={border} textMain={textMain} textMuted={textMuted}
              borderActive="rgba(99,102,241,0.45)"
              isDark={isDark}
            />

            {/* ── 2. Action (required) ── */}
            <Field
              icon="construct-outline" iconColor={blue}
              label="Action" required
              value={serviceFindings}
              onChangeText={v => { setServiceFindings(v); setFindingsError(''); }}
              placeholder="Describe what was done..."
              error={findingsError}
              inputBg={inputBg} border={border} textMain={textMain} textMuted={textMuted}
              borderActive="rgba(59,130,246,0.45)"
              isDark={isDark}
            />

            {/* ── 3. Recommendation (optional) ── */}
            <Field
              icon="bulb-outline" iconColor="#F59E0B"
              label="Recommendation" required={false}
              value={recommendation}
              onChangeText={setRecommendation}
              placeholder="Suggested follow-up actions, parts to replace, etc..."
              inputBg={inputBg} border={border} textMain={textMain} textMuted={textMuted}
              borderActive="rgba(245,158,11,0.45)"
              isDark={isDark}
            />

          </ScrollView>

          {/* Buttons */}
          <View style={styles.btnRow}>
            <TouchableOpacity style={[styles.cancelBtn, { borderColor: border }]} onPress={handleCancel} activeOpacity={0.75}>
              <Text style={[styles.cancelBtnText, { color: textMuted }]}>Cancel</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.submitBtn, { backgroundColor: green }]} onPress={handleConfirm} activeOpacity={0.85}>
              <Ionicons name="checkmark-circle" size={18} color="#fff" />
              <Text style={styles.submitBtnText}>Mark as Done</Text>
            </TouchableOpacity>
          </View>

          <View style={{ height: 24 }} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Field({ icon, iconColor, label, required, value, onChangeText, placeholder, error, inputBg, border, textMain, textMuted, borderActive, isDark }) {
  const activeBorder = value.trim() ? borderActive : (error ? '#F87171' : border);
  return (
    <View style={styles.fieldGroup}>
      <View style={styles.fieldLabelRow}>
        <Ionicons name={icon} size={14} color={iconColor} />
        <Text style={[styles.fieldLabel, { color: textMain }]}>{label}</Text>
        {required
          ? <View style={styles.requiredBadge}><Text style={styles.requiredText}>REQUIRED</Text></View>
          : <View style={[styles.optionalBadge, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)' }]}>
              <Text style={[styles.optionalText, { color: textMuted }]}>OPTIONAL</Text>
            </View>
        }
      </View>
      <View style={[styles.inputWrap, { backgroundColor: inputBg, borderColor: activeBorder }]}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={textMuted}
          multiline
          textAlignVertical="top"
          style={[styles.textarea, { color: textMain }]}
        />
      </View>
      {!!error && (
        <View style={styles.errorRow}>
          <Ionicons name="alert-circle" size={13} color="#F87171" />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: { borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: 20, paddingTop: 12, maxHeight: '92%' },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(150,150,150,0.4)', alignSelf: 'center', marginBottom: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 },
  iconWrap: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  title:    { fontSize: 20, fontWeight: '800' },
  subtitle: { fontSize: 12, marginTop: 2 },
  closeBtn: { width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center' },
  fieldGroup: { marginBottom: 16 },
  fieldLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
  fieldLabel: { fontSize: 14, fontWeight: '700', flex: 1 },
  requiredBadge: { backgroundColor: 'rgba(239,68,68,0.12)', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  requiredText: { fontSize: 9, fontWeight: '800', color: '#F87171', letterSpacing: 0.4 },
  optionalBadge: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  optionalText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.4 },
  inputWrap: { borderWidth: 1.5, borderRadius: 12, overflow: 'hidden' },
  textarea: { padding: 12, fontSize: 14, minHeight: 80 },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5 },
  errorText: { color: '#F87171', fontSize: 12, flex: 1 },
  btnRow: { flexDirection: 'row', gap: 12, marginTop: 16 },
  cancelBtn: { paddingVertical: 14, paddingHorizontal: 20, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
  cancelBtnText: { fontSize: 14, fontWeight: '600' },
  submitBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, paddingVertical: 14 },
  submitBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
