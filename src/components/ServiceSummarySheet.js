/**
 * ServiceSummarySheet — full service report shown after Mark as Done.
 *
 * Changes:
 *  - Signature is now collected HERE (client signs on the preview).
 *  - Signature section shows an inline SignaturePad when no signature yet.
 *  - Once signed, the URI is stored via onSignatureConfirm callback.
 *  - Print / Share PDF includes: diagnosticDone, serviceFindings,
 *    recommendation, parts, budget, fee, and signature.
 */
import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Modal, Image, ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { useTheme } from '../context/ThemeContext';
import SignaturePad from './SignaturePad';

export default function ServiceSummarySheet({ visible, ticket, onClose, onSignatureConfirm }) {
  const { isDark } = useTheme();
  const [printing, setPrinting] = useState(false);
  const [sharing,  setSharing]  = useState(false);
  const [showSigPad, setShowSigPad] = useState(false);
  const [sigRequired, setSigRequired] = useState(false); // shows prompt when print attempted without sig

  if (!ticket) return null;

  // ── Colours ──────────────────────────────────────────────────
  const bgSheet  = isDark ? '#0F1A2E' : '#F8FAFC';
  const cardBg   = isDark ? '#1A2640' : '#FFFFFF';
  const border   = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
  const textMain = isDark ? '#F8FAFC' : '#0F172A';
  const textMuted= isDark ? '#94A3B8' : '#64748B';
  const green    = '#10B981';
  const blue     = '#3B82F6';
  const amber    = '#F59E0B';

  // ── Derived data ─────────────────────────────────────────────
  const usedParts = (ticket.partsRequests || []).flatMap(req =>
    (req.parts || []).filter(p => p.usedOnSite)
  );
  const allParts = (ticket.partsRequests || []).flatMap(req => req.parts || []);

  const closedAt = ticket.closedAt
    ? new Date(ticket.closedAt).toLocaleString('en-PH', {
        year: 'numeric', month: 'long', day: 'numeric',
        hour: '2-digit', minute: '2-digit',
      })
    : '—';

  // ── Signature handlers ────────────────────────────────────────
  const handleSignatureConfirm = (uri) => {
    setShowSigPad(false);
    if (uri && onSignatureConfirm) onSignatureConfirm(uri);
  };

  // ── HTML builder for print / share ───────────────────────────
  const buildHtml = () => {
    const partsRows = usedParts.length > 0
      ? usedParts.map(p => `<tr><td>${p.name}</td><td style="text-align:center">${p.qty}</td></tr>`).join('')
      : '<tr><td colspan="2" style="text-align:center;color:#888">No parts used</td></tr>';

    const allPartsRows = allParts.length > 0
      ? allParts.map(p =>
          `<tr><td>${p.name}</td><td style="text-align:center">${p.qty}</td><td style="text-align:center">${p.usedOnSite ? '✓' : '—'}</td></tr>`
        ).join('')
      : '<tr><td colspan="3" style="text-align:center;color:#888">No parts requested</td></tr>';

    const budgetRows = (ticket.budgetRequests || []).length > 0
      ? ticket.budgetRequests.map(b =>
          `<tr><td>${b.purpose}</td><td>₱${parseFloat(b.amount).toFixed(2)}</td><td>${b.status}</td></tr>`
        ).join('')
      : '<tr><td colspan="3" style="text-align:center;color:#888">No budget requests</td></tr>';

    const diagRow = ticket.diagnosticDone
      ? `<tr><td><strong>Diagnostic Done</strong></td><td>${ticket.diagnosticDone}</td></tr>`
      : '';

    const recRow = ticket.recommendation
      ? `<div class="findings-box" style="margin-top:8px;border-color:#fde68a;background:#fffbeb">
           <strong style="color:#92400e">Recommendation:</strong><br/>${ticket.recommendation}
         </div>`
      : '';

    const sigHtml = ticket.signatureUri
      ? `<div style="margin-top:12px">
           <img src="${ticket.signatureUri}" style="width:280px;height:110px;border:1px solid #ccc;border-radius:6px;object-fit:contain;background:#fff" />
         </div>`
      : '<p style="color:#888;font-style:italic">No signature captured</p>';

    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <style>
    body { font-family: Arial, sans-serif; font-size: 13px; color: #1a1a2e; margin: 0; padding: 20px; }
    h1   { font-size: 20px; color: #0f172a; margin-bottom: 4px; }
    h2   { font-size: 14px; color: #3B82F6; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; margin-top: 20px; }
    .badge { display:inline-block; background:#dcfce7; color:#166534; border-radius:20px; padding:2px 12px; font-size:11px; font-weight:700; }
    .meta  { color: #64748b; font-size: 12px; margin-top: 4px; }
    table  { width:100%; border-collapse:collapse; margin-top:8px; }
    th     { background:#f1f5f9; text-align:left; padding:8px; font-size:12px; }
    td     { padding:7px 8px; border-bottom:1px solid #f1f5f9; font-size:12px; }
    .fee-box     { background:#f0fdf4; border:1px solid #bbf7d0; border-radius:8px; padding:12px 16px; margin-top:8px; }
    .fee-amount  { font-size:26px; font-weight:800; color:#166534; }
    .findings-box{ background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px; margin-top:8px; line-height:1.6; }
    .sig-label   { font-size:11px; color:#94a3b8; margin-top:4px; }
    .footer      { margin-top:30px; border-top:1px solid #e2e8f0; padding-top:12px; color:#94a3b8; font-size:11px; text-align:center; }
  </style>
</head>
<body>
  <h1>ES PRINT — Service Report</h1>
  <span class="badge">COMPLETED</span>
  <p class="meta">Ticket: <strong>${ticket.ticketNo}</strong> &nbsp;|&nbsp; Closed: ${closedAt}</p>

  <h2>Client Information</h2>
  <table>
    <tr><td><strong>Client</strong></td><td>${ticket.clientName}</td></tr>
    ${ticket.contactPerson ? `<tr><td><strong>Contact Person</strong></td><td>${ticket.contactPerson}</td></tr>` : ''}
    <tr><td><strong>Phone</strong></td><td>${ticket.clientContact}</td></tr>
    <tr><td><strong>Address</strong></td><td>${ticket.clientAddress || '—'}</td></tr>
    <tr><td><strong>Equipment</strong></td><td>${ticket.productModel || '—'} (S/N: ${ticket.serialNo || '—'})</td></tr>
    <tr><td><strong>Concern</strong></td><td>${ticket.concernType}</td></tr>
  </table>

  <h2>Service Findings</h2>
  <table>${diagRow}</table>
  <div class="findings-box">${ticket.serviceFindings || 'No findings recorded.'}</div>
  ${recRow}

  <h2>Parts Used On-Site</h2>
  <table>
    <tr><th>Part Name</th><th style="text-align:center">Qty</th></tr>
    ${partsRows}
  </table>

  <h2>All Parts Requested</h2>
  <table>
    <tr><th>Part Name</th><th style="text-align:center">Qty</th><th style="text-align:center">Used</th></tr>
    ${allPartsRows}
  </table>

  <h2>Budget Requests</h2>
  <table>
    <tr><th>Purpose</th><th>Amount</th><th>Status</th></tr>
    ${budgetRows}
  </table>

  <h2>Service Fee</h2>
  <div class="fee-box">
    <div class="fee-amount">${
      ticket.feeType === 'warranty' ? 'Warranty' :
      ticket.feeType === 'no_fee'   ? 'No Service Fee (Free)' :
      `₱${parseFloat(ticket.serviceFee || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`
    }</div>
    <div style="color:#166534;font-size:12px;margin-top:2px">${
      ticket.feeType === 'warranty' ? 'Covered under warranty' :
      ticket.feeType === 'no_fee'   ? 'No charge applied' :
      'Total service charge'
    }</div>
  </div>

  <h2>Client Signature</h2>
  ${sigHtml}
  <div class="sig-label">× Client acknowledged service completion</div>

  <h2>Service Personnel</h2>
  <table>
    <tr><td><strong>Technician</strong></td><td>${ticket.closedBy || '—'}</td></tr>
    <tr><td><strong>Arrival Location</strong></td><td>${ticket.arrivalLocation || '—'}</td></tr>
    <tr><td><strong>Closed Location</strong></td><td>${ticket.closedLocation || '—'}</td></tr>
  </table>

  <div class="footer">
    ES PRINT Technical Support &nbsp;|&nbsp; Service Report generated ${new Date().toLocaleString('en-PH')}
  </div>
</body>
</html>`;
  };

  const handlePrint = async () => {
    if (!ticket.signatureUri) { setSigRequired(true); return; }
    setPrinting(true);
    try { await Print.printAsync({ html: buildHtml() }); }
    catch (e) { console.warn('Print error:', e); }
    finally   { setPrinting(false); }
  };

  const handleShare = async () => {
    if (!ticket.signatureUri) { setSigRequired(true); return; }
    setSharing(true);
    try {
      const { uri } = await Print.printToFileAsync({ html: buildHtml() });
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: `Service Report — ${ticket.ticketNo}`,
      });
    } catch (e) { console.warn('Share error:', e); }
    finally      { setSharing(false); }
  };

  return (
    <>
      <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
        <View style={styles.overlay}>
          <View style={[styles.sheet, { backgroundColor: bgSheet }]}>
            <View style={[styles.handle, { backgroundColor: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.15)' }]} />

            {/* Header */}
            <View style={styles.topRow}>
              <View style={{ flex: 1 }}>
                <View style={[styles.doneBadge, { backgroundColor: 'rgba(16,185,129,0.15)', borderColor: 'rgba(16,185,129,0.35)' }]}>
                  <Ionicons name="checkmark-circle" size={14} color={green} />
                  <Text style={[styles.doneBadgeText, { color: green }]}>SERVICE COMPLETED</Text>
                </View>
                <Text style={[styles.sheetTitle, { color: textMain }]}>Service Summary</Text>
                <Text style={[styles.ticketNo, { color: textMuted }]}>{ticket.ticketNo} · {ticket.clientName}</Text>
              </View>
              <TouchableOpacity
                style={[styles.closeBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }]}
                onPress={onClose}
              >
                <Ionicons name="close" size={18} color={textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll}>

              {/* ── Diagnostic & Findings ── */}
              <SectionCard title="Service Findings" icon="document-text-outline" iconColor={blue} cardBg={cardBg} border={border} textMain={textMain} textMuted={textMuted}>
                {/* Diagnostic Done indicator */}
                {ticket.diagnosticDone !== undefined && ticket.diagnosticDone !== '' && (
                  <View style={[styles.diagRow, { backgroundColor: isDark ? 'rgba(99,102,241,0.10)' : 'rgba(99,102,241,0.06)', borderColor: 'rgba(99,102,241,0.25)' }]}>
                    <Ionicons name="pulse-outline" size={16} color="#6366F1" />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.diagLabel, { color: '#6366F1' }]}>Diagnostic Done</Text>
                      <Text style={[styles.findingsText, { color: textMain, fontSize: 13 }]}>{ticket.diagnosticDone}</Text>
                    </View>
                  </View>
                )}

                <Text style={[styles.findingsLabel, { color: textMuted }]}>Findings</Text>
                <Text style={[styles.findingsText, { color: textMain }]}>
                  {ticket.serviceFindings || 'No findings recorded.'}
                </Text>

                {!!ticket.recommendation && (
                  <>
                    <Text style={[styles.findingsLabel, { color: amber, marginTop: 10 }]}>Recommendation</Text>
                    <Text style={[styles.findingsText, { color: textMain }]}>{ticket.recommendation}</Text>
                  </>
                )}
              </SectionCard>

              {/* ── Parts Used ── */}
              <SectionCard title={`Parts Used On-Site (${usedParts.length})`} icon="construct-outline" iconColor={amber} cardBg={cardBg} border={border} textMain={textMain} textMuted={textMuted}>
                {usedParts.length === 0
                  ? <Text style={[styles.emptyText, { color: textMuted }]}>No parts marked as used</Text>
                  : usedParts.map((p, i) => (
                    <View key={i} style={[styles.partRow, i < usedParts.length - 1 && { borderBottomWidth: 1, borderBottomColor: border }]}>
                      <Ionicons name="checkmark-circle" size={14} color={green} />
                      <Text style={[styles.partName, { color: textMain }]}>{p.name}</Text>
                      <Text style={[styles.partQty, { color: textMuted }]}>×{p.qty}</Text>
                    </View>
                  ))
                }
              </SectionCard>

              {/* ── Budget Requests ── */}
              {(ticket.budgetRequests || []).length > 0 && (
                <SectionCard title="Budget Requests" icon="cash-outline" iconColor={blue} cardBg={cardBg} border={border} textMain={textMain} textMuted={textMuted}>
                  {ticket.budgetRequests.map((b, i) => (
                    <View key={i} style={[styles.budgetRow, i < ticket.budgetRequests.length - 1 && { borderBottomWidth: 1, borderBottomColor: border }]}>
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.budgetPurpose, { color: textMain }]}>{b.purpose}</Text>
                        <Text style={[styles.budgetMeta, { color: textMuted }]}>{b.status}</Text>
                      </View>
                      <Text style={[styles.budgetAmt, { color: green }]}>₱{parseFloat(b.amount).toFixed(2)}</Text>
                    </View>
                  ))}
                </SectionCard>
              )}

              {/* ── Service Fee ── */}
              <View style={[styles.feeCard, { backgroundColor: 'rgba(16,185,129,0.12)', borderColor: 'rgba(16,185,129,0.3)' }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.feeLabel, { color: green }]}>
                    {ticket.feeType === 'warranty' ? 'WARRANTY' : ticket.feeType === 'no_fee' ? 'NO SERVICE FEE' : 'SERVICE FEE'}
                  </Text>
                  <Text style={[styles.feeAmount, { color: textMain }]}>
                    {ticket.feeType === 'warranty'
                      ? 'Warranty'
                      : ticket.feeType === 'no_fee'
                      ? 'Free of charge'
                      : `₱${parseFloat(ticket.serviceFee || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`}
                  </Text>
                </View>
                <Ionicons
                  name={ticket.feeType === 'warranty' ? 'shield-checkmark' : ticket.feeType === 'no_fee' ? 'gift' : 'cash'}
                  size={32} color={green} style={{ opacity: 0.6 }}
                />
              </View>

              {/* ── Client Signature ── */}
              <SectionCard title="Client Signature" icon="create-outline" iconColor={blue} cardBg={cardBg} border={border} textMain={textMain} textMuted={textMuted}>
                {/* Banner shown when user tries to print without signing */}
                {sigRequired && !ticket.signatureUri && (
                  <View style={[styles.sigRequiredBanner, { backgroundColor: 'rgba(239,68,68,0.10)', borderColor: 'rgba(239,68,68,0.35)' }]}>
                    <Ionicons name="alert-circle" size={16} color="#F87171" />
                    <Text style={styles.sigRequiredText}>Signature required before printing. Please have the client sign below.</Text>
                  </View>
                )}
                {ticket.signatureUri ? (
                  <>
                    <View style={[styles.sigWrap, { borderColor: border, backgroundColor: '#FFFFFF' }]}>
                      <Image
                        source={{ uri: ticket.signatureUri }}
                        style={styles.sigImage}
                        resizeMode="contain"
                      />
                    </View>
                    <View style={styles.sigDoneRow}>
                      <Ionicons name="checkmark-circle" size={14} color={green} />
                      <Text style={[styles.sigCaption, { color: green }]}>Signature captured</Text>
                      {/* Allow re-signing */}
                      <TouchableOpacity onPress={() => setShowSigPad(true)} style={styles.reSignBtn}>
                        <Text style={[styles.reSignText, { color: blue }]}>Re-sign</Text>
                      </TouchableOpacity>
                    </View>
                  </>
                ) : (
                  <>
                    <Text style={[styles.sigPrompt, { color: textMuted }]}>
                      Client must sign to acknowledge service completion.
                    </Text>
                    <TouchableOpacity
                      style={[styles.signBtn, { backgroundColor: blue }]}
                      onPress={() => { setSigRequired(false); setShowSigPad(true); }}
                      activeOpacity={0.85}
                    >
                      <Ionicons name="create-outline" size={18} color="#fff" />
                      <Text style={styles.signBtnText}>Tap to Sign</Text>
                    </TouchableOpacity>
                  </>
                )}
                <Text style={[styles.sigCaption, { color: textMuted, marginTop: 4 }]}>
                  × Client acknowledged service completion
                </Text>
              </SectionCard>

              {/* ── Technician ── */}
              <SectionCard title="Service Personnel" icon="person-outline" iconColor={blue} cardBg={cardBg} border={border} textMain={textMain} textMuted={textMuted}>
                <InfoLine label="Technician" value={ticket.closedBy || '—'} textMain={textMain} textMuted={textMuted} />
                <InfoLine label="Arrival"    value={ticket.arrivalLocation || '—'} textMain={textMain} textMuted={textMuted} />
                <InfoLine label="Closed"     value={ticket.closedLocation || '—'}  textMain={textMain} textMuted={textMuted} last />
              </SectionCard>

              <View style={{ height: 16 }} />
            </ScrollView>

            {/* Footer actions */}
            <View style={[styles.footer, { borderTopColor: border }]}>
              <TouchableOpacity
                style={[styles.shareBtn, { borderColor: border }]}
                onPress={handleShare}
                disabled={sharing}
                activeOpacity={0.8}
              >
                {sharing
                  ? <ActivityIndicator size="small" color={blue} />
                  : <Ionicons name="share-outline" size={18} color={blue} />
                }
                <Text style={[styles.shareBtnText, { color: blue }]}>Share PDF</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.printBtn}
                onPress={handlePrint}
                disabled={printing}
                activeOpacity={0.85}
              >
                {printing
                  ? <ActivityIndicator size="small" color="#fff" />
                  : <Ionicons name="print-outline" size={18} color="#fff" />
                }
                <Text style={styles.printBtnText}>Print</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.doneBtn, { backgroundColor: 'rgba(16,185,129,0.15)', borderColor: 'rgba(16,185,129,0.3)' }]}
                onPress={onClose}
                activeOpacity={0.8}
              >
                <Ionicons name="checkmark" size={18} color={green} />
                <Text style={[styles.doneBtnText, { color: green }]}>Done</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Signature pad — rendered outside the main Modal to avoid z-index issues */}
      <SignaturePad
        visible={showSigPad}
        onConfirm={handleSignatureConfirm}
        onCancel={() => setShowSigPad(false)}
      />
    </>
  );
}

// ── Sub-components ────────────────────────────────────────────
function SectionCard({ title, icon, iconColor, cardBg, border, textMain, textMuted, children }) {
  return (
    <View style={[sStyles.card, { backgroundColor: cardBg, borderColor: border }]}>
      <View style={sStyles.cardHeader}>
        <Ionicons name={icon} size={16} color={iconColor} />
        <Text style={[sStyles.cardTitle, { color: textMain }]}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

function InfoLine({ label, value, textMain, textMuted, last }) {
  return (
    <View style={[sStyles.infoLine, !last && { borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.06)' }]}>
      <Text style={[sStyles.infoLabel, { color: textMuted }]}>{label}</Text>
      <Text style={[sStyles.infoValue, { color: textMain }]}>{value}</Text>
    </View>
  );
}

const sStyles = StyleSheet.create({
  card:       { borderRadius: 14, padding: 14, marginBottom: 12, borderWidth: 1 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  cardTitle:  { fontSize: 14, fontWeight: '700' },
  infoLine:   { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, gap: 12 },
  infoLabel:  { fontSize: 13, width: 90 },
  infoValue:  { fontSize: 13, fontWeight: '600', flex: 1, textAlign: 'right' },
});

const styles = StyleSheet.create({
  overlay:  { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  sheet:    { borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '94%', paddingTop: 12 },
  handle:   { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  topRow:   { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 20, marginBottom: 14, gap: 12 },
  doneBadge:     { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', borderWidth: 1, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 4, marginBottom: 6 },
  doneBadgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  sheetTitle:    { fontSize: 22, fontWeight: '800' },
  ticketNo:      { fontSize: 12, marginTop: 2 },
  closeBtn:      { width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center' },

  scroll: { paddingHorizontal: 20, paddingBottom: 8 },

  // Diagnostic row
  diagRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, marginBottom: 10 },
  diagLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4, marginBottom: 3 },
  diagText: { fontSize: 13, fontWeight: '700' },

  // Findings
  findingsLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5, marginBottom: 4 },
  findingsText:  { fontSize: 14, lineHeight: 21 },
  emptyText:     { fontSize: 13, fontStyle: 'italic' },

  // Parts
  partRow:  { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9 },
  partName: { flex: 1, fontSize: 13, fontWeight: '600' },
  partQty:  { fontSize: 13, fontWeight: '700' },

  // Budget
  budgetRow:     { flexDirection: 'row', alignItems: 'center', paddingVertical: 9 },
  budgetPurpose: { fontSize: 13, fontWeight: '600' },
  budgetMeta:    { fontSize: 11, marginTop: 2 },
  budgetAmt:     { fontSize: 15, fontWeight: '800' },

  // Fee card
  feeCard:   { flexDirection: 'row', alignItems: 'center', borderRadius: 14, padding: 16, marginBottom: 12, borderWidth: 1 },
  feeLabel:  { fontSize: 10, fontWeight: '800', letterSpacing: 0.7, marginBottom: 4 },
  feeAmount: { fontSize: 30, fontWeight: '800' },

  // Signature
  sigWrap:    { borderWidth: 1, borderRadius: 10, overflow: 'hidden', marginBottom: 6 },
  sigRequiredBanner: { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderWidth: 1, borderRadius: 10, padding: 10, marginBottom: 12 },
  sigRequiredText: { flex: 1, fontSize: 12, color: '#F87171', fontWeight: '600', lineHeight: 17 },  sigImage:   { width: '100%', height: 130 },
  sigDoneRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 },
  sigCaption: { fontSize: 11 },
  sigPrompt:  { fontSize: 13, marginBottom: 12, lineHeight: 18 },
  signBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, borderRadius: 12, paddingVertical: 14, marginBottom: 8,
  },
  signBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  reSignBtn:   { marginLeft: 'auto' },
  reSignText:  { fontSize: 11, fontWeight: '700' },

  // Footer
  footer:      { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingVertical: 14, borderTopWidth: 1 },
  shareBtn:    { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, borderWidth: 1.5, paddingVertical: 13 },
  shareBtnText:{ fontSize: 13, fontWeight: '700' },
  printBtn:    { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#3B82F6', borderRadius: 12, paddingVertical: 13 },
  printBtnText:{ color: '#fff', fontSize: 13, fontWeight: '700' },
  doneBtn:     { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, borderWidth: 1.5, paddingVertical: 13 },
  doneBtnText: { fontSize: 13, fontWeight: '700' },
});
