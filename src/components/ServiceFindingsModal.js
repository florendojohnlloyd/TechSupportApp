/**
 * ServiceFindingsModal — Fill-up form shown before Mark as Done.
 * Fields:
 *   • Diagnostic Done     — toggle checkbox
 *   • Service Findings    — multiline text (required)
 *   • Recommendation      — multiline text (optional)
 *
 * On submit, calls onConfirm({ diagnosticDone, serviceFindings, recommendation })
 */
import React, { useState } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  Modal, ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

export default function ServiceFindingsModal({ visible, onConfirm, onCancel }) {
  const { isDark } = useTheme();

  const [diagnosticDone, setDiagnosticDone] = useState(false);
  const [serviceFindings, setServiceFindings] = useState('');
  const [recommendation, setRecommendation] = useState('');
  const [findingsError, setFindingsError] = useState('');

  const bgSheet  = isDark ? '#141F33' : '#FFFFFF';
  const cardBg   = isDark ? '#1A2640' : '#F0F6FF';
  const inputBg  = isDark ? '#0D1829' : '#F8FAFC';
  const border   = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.08)';
  const textMain = isDark ? '#F8FAFC' : '#0F172A';
  const textMuted= isDark ? '#94A3B8' : '#64748B';
  const green    = '#10B981';
  const blue     = '#3B82F6';

  const reset = () => {
    setDiagnosticDone(false);
    setServiceFindings('');
    setRecommendation('');
    setFindingsError('');
  };

  const handleConfirm = () => {
    if (!serviceFindings.trim()) {
      setFindingsError('Service Findings is required.');
      return;
    }
    const data = {
      diagnosticDone,
      serviceFindings: serviceFindings.trim(),
      recommendation: recommendation.trim(),
    };
    reset();
    onConfirm(data);
  };

  const handleCancel = () => {
    reset();
    onCancel();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleCancel}
    >
      <View style={styles.overlay}>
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

          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingBottom: 8 }}
          >
            {/* ── 1. Diagnostic Done toggle ── */}
            <TouchableOpacity
              style={[
                styles.diagnosticRow,
                {
                  backgroundColor: diagnosticDone
                    ? (isDark ? 'rgba(16,185,129,0.15)' : 'rgba(16,185,129,0.08)')
                    : cardBg,
                  borderColor: diagnosticDone ? 'rgba(16,185,129,0.4)' : border,
                },
              ]}
              onPress={() => setDiagnosticDone(v => !v)}
              activeOpacity={0.8}
            >
              <View style={[
                styles.diagCheckbox,
                {
                  borderColor: diagnosticDone ? green : (isDark ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.2)'),
                  backgroundColor: diagnosticDone ? green : 'transparent',
                },
              ]}>
                {diagnosticDone && <Ionicons name="checkmark" size={14} color="#fff" />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.diagLabel, { color: diagnosticDone ? green : textMain }]}>
                  Diagnostic Done
                </Text>
                <Text style={[styles.diagSub, { color: textMuted }]}>
                  Confirm that full diagnostic was completed
                </Text>
              </View>
              {diagnosticDone && (
                <View style={[styles.diagBadge, { backgroundColor: 'rgba(16,185,129,0.15)', borderColor: 'rgba(16,185,129,0.35)' }]}>
                  <Text style={[styles.diagBadgeText, { color: green }]}>DONE</Text>
                </View>
              )}
            </TouchableOpacity>

            {/* ── 2. Service Findings (required) ── */}
            <View style={styles.fieldGroup}>
              <View style={styles.fieldLabelRow}>
                <Ionicons name="search-outline" size={14} color={blue} />
                <Text style={[styles.fieldLabel, { color: textMain }]}>Service Findings</Text>
                <View style={styles.requiredBadge}>
                  <Text style={styles.requiredText}>REQUIRED</Text>
                </View>
              </View>
              <View style={[
                styles.inputWrap,
                {
                  backgroundColor: inputBg,
                  borderColor: findingsError ? '#F87171' : (serviceFindings.trim() ? 'rgba(59,130,246,0.4)' : border),
                },
              ]}>
                <TextInput
                  value={serviceFindings}
                  onChangeText={v => { setServiceFindings(v); setFindingsError(''); }}
                  placeholder="Describe what was found and what was done..."
                  placeholderTextColor={textMuted}
                  multiline
                  textAlignVertical="top"
                  style={[styles.textarea, { color: textMain }]}
                />
              </View>
              {!!findingsError && (
                <View style={styles.errorRow}>
                  <Ionicons name="alert-circle" size={13} color="#F87171" />
                  <Text style={styles.errorText}>{findingsError}</Text>
                </View>
              )}
            </View>

            {/* ── 3. Recommendation (optional) ── */}
            <View style={styles.fieldGroup}>
              <View style={styles.fieldLabelRow}>
                <Ionicons name="bulb-outline" size={14} color="#F59E0B" />
                <Text style={[styles.fieldLabel, { color: textMain }]}>Recommendation</Text>
                <View style={[styles.optionalBadge, { backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)' }]}>
                  <Text style={[styles.optionalText, { color: textMuted }]}>OPTIONAL</Text>
                </View>
              </View>
              <View style={[
                styles.inputWrap,
                {
                  backgroundColor: inputBg,
                  borderColor: recommendation.trim() ? 'rgba(245,158,11,0.4)' : border,
                },
              ]}>
                <TextInput
                  value={recommendation}
                  onChangeText={setRecommendation}
                  placeholder="Suggested follow-up actions, parts to replace, etc..."
                  placeholderTextColor={textMuted}
                  multiline
                  textAlignVertical="top"
                  style={[styles.textarea, { color: textMain }]}
                />
              </View>
            </View>
          </ScrollView>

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
              style={[styles.submitBtn, { backgroundColor: green }]}
              onPress={handleConfirm}
              activeOpacity={0.85}
            >
              <Ionicons name="checkmark-circle" size={18} color="#fff" />
              <Text style={styles.submitBtnText}>Mark as Done</Text>
            </TouchableOpacity>
          </View>

          <View style={{ height: 24 }} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 28, borderTopRightRadius: 28,
    paddingHorizontal: 20, paddingTop: 12,
    maxHeight: '92%',
  },
  handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(150,150,150,0.4)', alignSelf: 'center', marginBottom: 16 },

  header: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 },
  iconWrap: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  title: { fontSize: 20, fontWeight: '800' },
  subtitle: { fontSize: 12, marginTop: 2 },
  closeBtn: { width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center' },

  // Diagnostic Done
  diagnosticRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    borderWidth: 1.5, borderRadius: 14, padding: 14, marginBottom: 16,
  },
  diagCheckbox: { width: 24, height: 24, borderRadius: 7, borderWidth: 2, justifyContent: 'center', alignItems: 'center' },
  diagLabel: { fontSize: 15, fontWeight: '700' },
  diagSub: { fontSize: 12, marginTop: 2 },
  diagBadge: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  diagBadgeText: { fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },

  // Fields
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

  // Buttons
  btnRow: { flexDirection: 'row', gap: 12, marginTop: 16 },
  cancelBtn: { paddingVertical: 14, paddingHorizontal: 20, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
  cancelBtnText: { fontSize: 14, fontWeight: '600' },
  submitBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 8, borderRadius: 12, paddingVertical: 14,
  },
  submitBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
