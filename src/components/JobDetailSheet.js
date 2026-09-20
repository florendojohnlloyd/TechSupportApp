/**
 * JobDetailSheet — ES PRINT field-service job detail bottom sheet.
 * Shows when FSE taps a ticket card from the Home schedule.
 * Matches the mock: SCHEDULED badge, site info, task checklist,
 * van inventory, Complete Work Order button.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useTickets } from '../context/TicketContext';
import { getStatusLabel } from '../utils/ticketUtils';
import BlurBottomSheet from './BlurBottomSheet';
import { PressableScale } from './Animated';

const TASK_DEFAULTS = [
  'Lock-Out Tag-Out (LOTO) verification',
  'Equipment diagnostic & inspection',
  'Issue identification & resolution',
  'Customer sign-off & work order closeout',
];

export default function JobDetailSheet({ visible, ticket, onClose, onOpenFull }) {
  const { colors, isDark } = useTheme();
  const { user } = useAuth();
  const { updateTicket } = useTickets();
  const [checklist, setChecklist] = useState(
    TASK_DEFAULTS.map((t, i) => ({ id: i, text: t, done: i < 1 }))
  );

  if (!ticket) return null;

  const toggleTask = (id) => {
    setChecklist(prev => prev.map(t => t.id === id ? { ...t, done: !t.done } : t));
  };

  const completeWorkOrder = () => {
    Alert.alert(
      'Complete Work Order',
      `Mark ${ticket.ticketNo} as completed?\n\nCustomer sign-off will be recorded.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Complete',
          onPress: () => {
            updateTicket(ticket.id, { status: 'CLOSED' }, {
              status: 'CLOSED',
              note: `Work order completed. Customer verified sign-off.`,
              by: user.name,
              at: new Date().toISOString(),
            });
            onClose();
          },
        },
      ]
    );
  };

  const statusLabel = getStatusLabel(ticket.status).toUpperCase();
  const sheetBg = isDark ? '#141F33' : '#F0F4FF';
  const cardBg = isDark ? '#1A2640' : '#E8EEF8';
  const borderColor = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
  const textMain = isDark ? '#F8FAFC' : '#0F172A';
  const textMuted = isDark ? '#94A3B8' : '#64748B';
  const accentBlue = '#60A5FA';
  const accentBlueBg = isDark ? 'rgba(59,130,246,0.15)' : 'rgba(59,130,246,0.1)';

  return (
    <BlurBottomSheet visible={visible} onClose={onClose} maxHeight={0.88}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 6 }}>
            <View style={[styles.badge, { backgroundColor: accentBlueBg, borderColor: 'rgba(59,130,246,0.3)' }]}>
              <Text style={[styles.badgeText, { color: accentBlue }]}>{statusLabel}</Text>
            </View>
            <Text style={[styles.title, { color: textMain }]}>{ticket.clientName}</Text>
            <Text style={[styles.woId, { color: textMuted }]}>#{ticket.ticketNo}</Text>
          </View>
          <TouchableOpacity onPress={onClose} style={[styles.closeBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.07)' }]}>
            <Ionicons name="close" size={18} color={textMuted} />
          </TouchableOpacity>
        </View>

        {/* Site & Contact Information */}
        <View style={[styles.card, { backgroundColor: cardBg, borderColor }]}>
          <Text style={[styles.cardTitle, { color: accentBlue }]}>SITE & CONTACT INFORMATION</Text>
          <InfoRow label="Facility" value={ticket.clientName} textMain={textMain} textMuted={textMuted} />
          <InfoRow label="Address" value={ticket.clientAddress || 'N/A'} textMain={textMain} textMuted={textMuted} />
          <InfoRow label="Contact" value={ticket.clientContact || 'N/A'} textMain={textMain} textMuted={textMuted} last />
        </View>

        {/* Concern */}
        <View style={[styles.card, { backgroundColor: cardBg, borderColor }]}>
          <Text style={[styles.cardTitle, { color: accentBlue }]}>CONCERN / WORK DESCRIPTION</Text>
          <Text style={[styles.concernText, { color: textMuted }]}>{ticket.concern}</Text>
          <View style={styles.concernMeta}>
            <View style={[styles.metaPill, { backgroundColor: accentBlueBg }]}>
              <Text style={[styles.metaPillText, { color: accentBlue }]}>{ticket.concernType}</Text>
            </View>
            {ticket.productModel ? (
              <View style={[styles.metaPill, { backgroundColor: isDark ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.05)' }]}>
                <Text style={[styles.metaPillText, { color: textMuted }]}>{ticket.productModel}</Text>
              </View>
            ) : null}
          </View>
        </View>

        {/* Required Task Checklist */}
        <View style={[styles.card, { backgroundColor: cardBg, borderColor }]}>
          <Text style={[styles.cardTitle, { color: accentBlue }]}>REQUIRED TASK CHECKLIST</Text>
          {checklist.map(task => (
            <TouchableOpacity key={task.id} style={styles.checkRow} onPress={() => toggleTask(task.id)} activeOpacity={0.75}>
              <View style={[styles.checkbox, task.done && styles.checkboxDone]}>
                {task.done && <Ionicons name="checkmark" size={13} color="#fff" />}
              </View>
              <Text style={[styles.checkText, { color: task.done ? textMuted : textMain }, task.done && styles.checkTextDone]}>
                {task.text}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* Allocated Van Inventory */}
        <View style={[styles.card, { backgroundColor: cardBg, borderColor }]}>
          <Text style={[styles.cardTitle, { color: accentBlue }]}>ALLOCATED VAN INVENTORY</Text>
          <View style={styles.pillsRow}>
            <PartPill text="1x Pressure Transducer #PT-90" dark={isDark} />
            <PartPill text="2x O-Ring Seals #OR-22" dark={isDark} />
            <PartPill text="1x Synthetic Lube (100ml)" dark={isDark} />
          </View>
        </View>

        {/* View Full Details link */}
        {onOpenFull && (
          <TouchableOpacity style={styles.fullLink} onPress={() => { onClose(); setTimeout(onOpenFull, 100); }}>
            <Text style={[styles.fullLinkText, { color: accentBlue }]}>View Full Ticket Details →</Text>
          </TouchableOpacity>
        )}

        {/* Complete Work Order */}
        <PressableScale style={styles.completeBtn} onPress={completeWorkOrder}>
          <Text style={styles.completeBtnText}>Complete Work Order</Text>
        </PressableScale>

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

function PartPill({ text, dark }) {
  return (
    <View style={[styles.partPill, { backgroundColor: dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)', borderColor: dark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.08)' }]}>
      <Text style={[styles.partPillText, { color: dark ? '#94A3B8' : '#64748B' }]}>{text}</Text>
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
  concernText: { fontSize: 13, lineHeight: 19, marginBottom: 12 },
  concernMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metaPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  metaPillText: { fontSize: 11, fontWeight: '700' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' },
  checkbox: { width: 20, height: 20, borderRadius: 4, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.25)', justifyContent: 'center', alignItems: 'center' },
  checkboxDone: { backgroundColor: '#3B82F6', borderColor: '#3B82F6' },
  checkText: { fontSize: 13, flex: 1, lineHeight: 18 },
  checkTextDone: { textDecorationLine: 'line-through', opacity: 0.6 },
  pillsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  partPill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1 },
  partPillText: { fontSize: 12, fontWeight: '600' },
  fullLink: { alignItems: 'center', paddingVertical: 12 },
  fullLinkText: { fontSize: 13, fontWeight: '700' },
  completeBtn: { backgroundColor: '#3B82F6', borderRadius: 14, paddingVertical: 17, alignItems: 'center', marginTop: 8 },
  completeBtnText: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 0.3 },
});
