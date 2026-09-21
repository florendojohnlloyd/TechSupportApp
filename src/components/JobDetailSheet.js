/**
 * JobDetailSheet — ES PRINT accept-ticket bottom sheet.
 * Shows when FSE taps "Accept Ticket" on the Home schedule.
 * Simple accept flow: site info + optional note + Accept & Start.
 * Completion (Mark as Service Done etc.) happens inside the ticket detail.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, TextInput, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useTickets } from '../context/TicketContext';
import { getStatusLabel } from '../utils/ticketUtils';
import BlurBottomSheet from './BlurBottomSheet';
import { PressableScale } from './Animated';

export default function JobDetailSheet({ visible, ticket, onClose, onOpenFull }) {
  const { isDark } = useTheme();
  const { user } = useAuth();
  const { updateTicket } = useTickets();
  const [note, setNote] = useState('');

  if (!ticket) return null;

  const acceptAndStart = () => {
    updateTicket(ticket.id, { status: 'ONSITE' }, {
      status: 'ONSITE',
      note: note.trim()
        ? `${user.name} accepted the ticket. Note: ${note.trim()}`
        : `${user.name} accepted the ticket. Dispatch notified.`,
      by: user.name,
      at: new Date().toISOString(),
    });
    setNote('');
    onClose();
    // Open the full ticket so the FSE can proceed with the service flow
    if (onOpenFull) setTimeout(onOpenFull, 120);
  };

  const statusLabel = getStatusLabel(ticket.status).toUpperCase();

  // colours
  const cardBg   = isDark ? '#1A2640' : '#E8EEF8';
  const inputBg  = isDark ? '#0D1829' : '#DDEAF8';
  const border   = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';
  const textMain = isDark ? '#F8FAFC' : '#0F172A';
  const textMuted= isDark ? '#94A3B8' : '#64748B';
  const blue     = '#3B82F6';
  const blueTxt  = '#60A5FA';
  const blueBg   = isDark ? 'rgba(59,130,246,0.15)' : 'rgba(59,130,246,0.1)';

  return (
    <BlurBottomSheet visible={visible} onClose={onClose} maxHeight={0.82}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1, gap: 6 }}>
            <View style={[styles.badge, { backgroundColor: blueBg, borderColor: 'rgba(59,130,246,0.3)' }]}>
              <Text style={[styles.badgeText, { color: blueTxt }]}>{statusLabel}</Text>
            </View>
            <Text style={[styles.title, { color: textMain }]}>{ticket.clientName}</Text>
            <Text style={[styles.woId, { color: textMuted }]}>#{ticket.ticketNo}</Text>
          </View>
          <TouchableOpacity onPress={onClose} style={[styles.closeBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.07)' }]}>
            <Ionicons name="close" size={18} color={textMuted} />
          </TouchableOpacity>
        </View>

        {/* Site & Contact Information */}
        <View style={[styles.card, { backgroundColor: cardBg, borderColor: border }]}>
          <Text style={[styles.cardTitle, { color: blueTxt }]}>SITE & CONTACT INFORMATION</Text>
          <InfoRow label="Facility" value={ticket.clientName} textMain={textMain} textMuted={textMuted} />
          <InfoRow label="Address" value={ticket.clientAddress || 'N/A'} textMain={textMain} textMuted={textMuted} />
          <InfoRow label="Contact" value={ticket.clientContact || 'N/A'} textMain={textMain} textMuted={textMuted} />
          {ticket.scheduledDate ? (
            <InfoRow label="Schedule" value={ticket.scheduledDate} textMain={textMain} textMuted={textMuted} last />
          ) : null}
        </View>

        {/* Concern (read-only summary) */}
        <View style={[styles.card, { backgroundColor: cardBg, borderColor: border }]}>
          <Text style={[styles.cardTitle, { color: blueTxt }]}>WORK DESCRIPTION</Text>
          <Text style={[styles.concernText, { color: textMuted }]}>{ticket.concern}</Text>
          <View style={styles.concernMeta}>
            <View style={[styles.metaPill, { backgroundColor: blueBg }]}>
              <Text style={[styles.metaPillText, { color: blueTxt }]}>{ticket.concernType}</Text>
            </View>
          </View>
        </View>

        {/* Optional acceptance note */}
        <Text style={[styles.fieldLabel, { color: textMain }]}>Acceptance Note (optional)</Text>
        <View style={[styles.inputBox, { backgroundColor: inputBg, borderColor: border }]}>
          <TextInput
            value={note}
            onChangeText={setNote}
            placeholder="e.g. ETA 30 mins, bringing spare parts..."
            placeholderTextColor={textMuted}
            multiline
            style={[styles.input, { color: textMain }]}
          />
        </View>

        {/* Accept & Start */}
        <PressableScale style={[styles.acceptBtn, { backgroundColor: blue }]} onPress={acceptAndStart}>
          <Ionicons name="flash" size={17} color="#fff" />
          <Text style={styles.acceptBtnText}>Accept & Start Onsite</Text>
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
  fieldLabel: { fontSize: 14, fontWeight: '700', marginBottom: 8, marginTop: 4 },
  inputBox: { borderRadius: 12, borderWidth: 1, paddingHorizontal: 14, paddingVertical: 4, marginBottom: 16 },
  input: { fontSize: 15, paddingVertical: 10, minHeight: 60, textAlignVertical: 'top' },
  acceptBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 14, paddingVertical: 16 },
  acceptBtnText: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 0.3 },
});
