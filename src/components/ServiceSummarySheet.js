/**
 * ServiceSummarySheet — service report after Mark as Done.
 *
 * Flow:
 *  1. Summary sheet — all service details, no signature.
 *  2. "Sign & Print" → opens PrintPreviewModal.
 *  3. Client signs in PrintPreviewModal, signature saved to ticket.
 *  4. Print / Share PDF includes signature.
 *
 * Key fix: SignaturePad is lifted to the TOP level (ServiceSummarySheet),
 * not nested inside PrintPreviewModal, to avoid Android double-modal bug
 * where the signature confirms but never shows because the state update
 * is lost behind the stacked modals.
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

// ─────────────────────────────────────────────────────────────
// PrintPreviewModal — receives sigUri as a PROP, no local sig state
// ─────────────────────────────────────────────────────────────
function PrintPreviewModal({ visible, ticket, sigUri, onRequestSign, onClose }) {
  const { isDark } = useTheme();
  const [printing, setPrinting] = useState(false);
  const [sharing,  setSharing]  = useState(false);

  const bgSheet  = isDark ? '#0B1424' : '#FFFFFF';
  const cardBg   = isDark ? '#131F33' : '#F8FAFC';
  const border   = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
  const textMain = isDark ? '#F8FAFC' : '#0F172A';
  const textMuted= isDark ? '#94A3B8' : '#64748B';
  const green    = '#10B981';
  const blue     = '#3B82F6';

  if (!ticket) return null;

  const usedParts  = (ticket.partsRequests || []).flatMap(r => (r.parts || []).filter(p => p.usedOnSite));
  const usedBackup = (ticket.backupParts   || []).filter(p => p.usedOnSite);
  const allUsed    = [...usedBackup, ...usedParts];

  const buildHtml = () => {
    const partsRows = allUsed.length > 0
      ? allUsed.map(p => `<tr><td>${p.name}</td><td style="text-align:center">${p.qty || '—'}</td></tr>`).join('')
      : '<tr><td colspan="2" style="text-align:center;color:#888">No parts used</td></tr>';

    const allPartsRows = (ticket.partsRequests || []).flatMap(r => r.parts || []).length > 0
      ? (ticket.partsRequests || []).flatMap(r => r.parts || []).map(p =>
          `<tr><td>${p.name}</td><td style="text-align:center">${p.qty}</td><td style="text-align:center">${p.usedOnSite ? '✓' : '—'}</td></tr>`
        ).join('') : '<tr><td colspan="3" style="text-align:center;color:#888">No parts requested</td></tr>';

    const budgetRows = (ticket.budgetRequests || []).length > 0
      ? ticket.budgetRequests.map(b =>
          `<tr><td>${b.purpose}</td><td>₱${parseFloat(b.amount).toFixed(2)}</td><td>${b.status}</td></tr>`
        ).join('') : '<tr><td colspan="3" style="text-align:center;color:#888">No budget requests</td></tr>';

    const diagRow  = ticket.diagnosticDone ? `<tr><td><strong>Diagnostic Done</strong></td><td>${ticket.diagnosticDone}</td></tr>` : '';
    const recBlock = ticket.recommendation
      ? `<div class="findings-box" style="margin-top:8px;border-color:#fde68a;background:#fffbeb"><strong style="color:#92400e">Recommendation:</strong><br/>${ticket.recommendation}</div>` : '';
    const sigHtml  = sigUri
      ? `<div style="margin-top:12px"><img src="${sigUri}" style="width:280px;height:110px;border:1px solid #ccc;border-radius:6px;object-fit:contain;background:#fff"/></div>`
      : '<p style="color:#888;font-style:italic">No signature captured</p>';
    const closedAt = ticket.closedAt
      ? new Date(ticket.closedAt).toLocaleString('en-PH', { year:'numeric', month:'long', day:'numeric', hour:'2-digit', minute:'2-digit' }) : '—';

    return `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<style>
body{font-family:Arial,sans-serif;font-size:13px;color:#1a1a2e;margin:0;padding:20px}
h1{font-size:20px;color:#0f172a;margin-bottom:4px}
h2{font-size:14px;color:#3B82F6;border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin-top:20px}
.badge{display:inline-block;background:#dcfce7;color:#166534;border-radius:20px;padding:2px 12px;font-size:11px;font-weight:700}
.meta{color:#64748b;font-size:12px;margin-top:4px}
table{width:100%;border-collapse:collapse;margin-top:8px}
th{background:#f1f5f9;text-align:left;padding:8px;font-size:12px}
td{padding:7px 8px;border-bottom:1px solid #f1f5f9;font-size:12px}
.fee-box{background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:12px 16px;margin-top:8px}
.fee-amount{font-size:26px;font-weight:800;color:#166534}
.findings-box{background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px;margin-top:8px;line-height:1.6}
.sig-label{font-size:11px;color:#94a3b8;margin-top:4px}
.footer{margin-top:30px;border-top:1px solid #e2e8f0;padding-top:12px;color:#94a3b8;font-size:11px;text-align:center}
</style></head><body>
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
${recBlock}
<h2>Parts Used On-Site</h2>
<table><tr><th>Part Name</th><th style="text-align:center">Qty</th></tr>${partsRows}</table>
<h2>All Parts Requested</h2>
<table><tr><th>Part Name</th><th style="text-align:center">Qty</th><th style="text-align:center">Used</th></tr>${allPartsRows}</table>
<h2>Budget Requests</h2>
<table><tr><th>Purpose</th><th>Amount</th><th>Status</th></tr>${budgetRows}</table>
<h2>Service Fee</h2>
<div class="fee-box">
  <div class="fee-amount">${ticket.feeType==='warranty'?'Warranty':ticket.feeType==='no_fee'?'No Service Fee (Free)':`₱${parseFloat(ticket.serviceFee||0).toLocaleString('en-PH',{minimumFractionDigits:2})}`}</div>
  <div style="color:#166534;font-size:12px;margin-top:2px">${ticket.feeType==='warranty'?'Covered under warranty':ticket.feeType==='no_fee'?'No charge applied':'Total service charge'}</div>
</div>
<h2>Client Signature</h2>
${sigHtml}
<div class="sig-label">× Client acknowledged service completion</div>
<h2>Service Personnel</h2>
<table>
  <tr><td><strong>Technician</strong></td><td>${ticket.closedBy||'—'}</td></tr>
  <tr><td><strong>Arrival Location</strong></td><td>${ticket.arrivalLocation||'—'}</td></tr>
  <tr><td><strong>Closed Location</strong></td><td>${ticket.closedLocation||'—'}</td></tr>
</table>
<div class="footer">ES PRINT Technical Support &nbsp;|&nbsp; Report generated ${new Date().toLocaleString('en-PH')}</div>
</body></html>`;
  };

  const handlePrint = async () => {
    setPrinting(true);
    try { await Print.printAsync({ html: buildHtml() }); }
    catch (e) { console.warn('Print error:', e); }
    finally   { setPrinting(false); }
  };

  const handleShare = async () => {
    setSharing(true);
    try {
      const { uri } = await Print.printToFileAsync({ html: buildHtml() });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `Service Report — ${ticket.ticketNo}` });
    } catch (e) { console.warn('Share error:', e); }
    finally      { setSharing(false); }
  };

  const closedAt = ticket.closedAt
    ? new Date(ticket.closedAt).toLocaleString('en-PH', { month: 'long', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={pStyles.overlay}>
        <View style={[pStyles.sheet, { backgroundColor: bgSheet }]}>

          <View style={pStyles.handle} />
          <View style={[pStyles.header, { borderBottomColor: border }]}>
            <View style={{ flex: 1 }}>
              <Text style={[pStyles.title, { color: textMain }]}>Sign & Print Preview</Text>
              <Text style={[pStyles.sub, { color: textMuted }]}>{ticket.ticketNo} · {closedAt}</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={[pStyles.closeBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }]}>
              <Ionicons name="close" size={18} color={textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={pStyles.scroll}>

            {/* Client info */}
            <View style={[pStyles.infoCard, { backgroundColor: cardBg, borderColor: border }]}>
              <Text style={[pStyles.infoCardTitle, { color: textMuted }]}>CLIENT INFORMATION</Text>
              <PRow label="Client"    value={ticket.clientName}    textMain={textMain} textMuted={textMuted} border={border} />
              {ticket.contactPerson && <PRow label="Contact" value={ticket.contactPerson} textMain={textMain} textMuted={textMuted} border={border} />}
              <PRow label="Phone"     value={ticket.clientContact || '—'} textMain={textMain} textMuted={textMuted} border={border} />
              <PRow label="Address"   value={ticket.clientAddress || '—'} textMain={textMain} textMuted={textMuted} border={border} />
              <PRow label="Equipment" value={`${ticket.productModel || '—'} · ${ticket.serialNo || '—'}`} textMain={textMain} textMuted={textMuted} border={border} />
              <PRow label="Concern"   value={ticket.concernType}   textMain={textMain} textMuted={textMuted} border={border} last />
            </View>

            {/* Findings */}
            <View style={[pStyles.infoCard, { backgroundColor: cardBg, borderColor: border }]}>
              <Text style={[pStyles.infoCardTitle, { color: textMuted }]}>SERVICE FINDINGS</Text>
              {ticket.diagnosticDone ? <PRow label="Diagnostic" value={ticket.diagnosticDone} textMain={textMain} textMuted={textMuted} border={border} /> : null}
              <PRow label="Findings" value={ticket.serviceFindings || '—'} textMain={textMain} textMuted={textMuted} border={border} multiline />
              {ticket.recommendation
                ? <PRow label="Recommendation" value={ticket.recommendation} textMain={textMain} textMuted={textMuted} border={border} multiline last />
                : null}
            </View>

            {/* Parts used */}
            {allUsed.length > 0 && (
              <View style={[pStyles.infoCard, { backgroundColor: cardBg, borderColor: border }]}>
                <Text style={[pStyles.infoCardTitle, { color: textMuted }]}>PARTS USED ON-SITE</Text>
                {allUsed.map((p, i) => (
                  <View key={i} style={[pStyles.partRow, i < allUsed.length - 1 && { borderBottomWidth: 1, borderBottomColor: border }]}>
                    <Ionicons name="checkmark-circle" size={13} color={green} />
                    <Text style={[pStyles.partName, { color: textMain }]}>{p.name}</Text>
                    {p.qty && <Text style={[pStyles.partQty, { color: textMuted }]}>×{p.qty}</Text>}
                  </View>
                ))}
              </View>
            )}

            {/* Fee */}
            <View style={[pStyles.feeRow, { backgroundColor: 'rgba(16,185,129,0.10)', borderColor: 'rgba(16,185,129,0.25)' }]}>
              <View>
                <Text style={[pStyles.feeLabel, { color: green }]}>
                  {ticket.feeType === 'warranty' ? 'WARRANTY' : ticket.feeType === 'no_fee' ? 'NO SERVICE FEE' : 'SERVICE FEE'}
                </Text>
                <Text style={[pStyles.feeAmt, { color: textMain }]}>
                  {ticket.feeType === 'warranty' ? 'Warranty' : ticket.feeType === 'no_fee' ? 'Free'
                    : `₱${parseFloat(ticket.serviceFee || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`}
                </Text>
              </View>
              <Ionicons name={ticket.feeType === 'warranty' ? 'shield-checkmark' : ticket.feeType === 'no_fee' ? 'gift' : 'cash'} size={28} color={green} style={{ opacity: 0.5 }} />
            </View>

            {/* Technician */}
            <View style={[pStyles.infoCard, { backgroundColor: cardBg, borderColor: border }]}>
              <Text style={[pStyles.infoCardTitle, { color: textMuted }]}>SERVICE PERSONNEL</Text>
              <PRow label="Technician" value={ticket.closedBy || '—'} textMain={textMain} textMuted={textMuted} border={border} />
              <PRow label="Arrival"    value={ticket.arrivalLocation || '—'} textMain={textMain} textMuted={textMuted} border={border} />
              <PRow label="Closed At"  value={ticket.closedLocation || '—'}  textMain={textMain} textMuted={textMuted} border={border} last />
            </View>

            {/* Signature — calls onRequestSign which opens SignaturePad at the TOP level */}
            <View style={[pStyles.sigCard, { backgroundColor: cardBg, borderColor: sigUri ? 'rgba(16,185,129,0.4)' : 'rgba(59,130,246,0.4)' }]}>
              <View style={pStyles.sigCardHeader}>
                <Ionicons name="create-outline" size={16} color={sigUri ? green : blue} />
                <Text style={[pStyles.sigCardTitle, { color: textMain }]}>Client Signature</Text>
                {sigUri && (
                  <TouchableOpacity onPress={onRequestSign}>
                    <Text style={[pStyles.reSignText, { color: blue }]}>Re-sign</Text>
                  </TouchableOpacity>
                )}
              </View>

              {sigUri ? (
                <View style={[pStyles.sigWrap, { borderColor: border, backgroundColor: '#fff' }]}>
                  <Image source={{ uri: sigUri }} style={pStyles.sigImage} resizeMode="contain" />
                </View>
              ) : (
                <TouchableOpacity style={[pStyles.signBtn, { backgroundColor: blue }]} onPress={onRequestSign} activeOpacity={0.85}>
                  <Ionicons name="create-outline" size={18} color="#fff" />
                  <Text style={pStyles.signBtnText}>Client Signs Here</Text>
                </TouchableOpacity>
              )}
              <Text style={[pStyles.sigCaption, { color: textMuted }]}>× Client acknowledges service completion</Text>
            </View>

            <View style={{ height: 16 }} />
          </ScrollView>

          <View style={[pStyles.footer, { borderTopColor: border }]}>
            <TouchableOpacity style={[pStyles.shareBtn, { borderColor: border }]} onPress={handleShare} disabled={sharing} activeOpacity={0.8}>
              {sharing ? <ActivityIndicator size="small" color={blue} /> : <Ionicons name="share-outline" size={18} color={blue} />}
              <Text style={[pStyles.shareBtnText, { color: blue }]}>Share PDF</Text>
            </TouchableOpacity>
            <TouchableOpacity style={pStyles.printBtn} onPress={handlePrint} disabled={printing} activeOpacity={0.85}>
              {printing ? <ActivityIndicator size="small" color="#fff" /> : <Ionicons name="print-outline" size={18} color="#fff" />}
              <Text style={pStyles.printBtnText}>Print</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function PRow({ label, value, textMain, textMuted, border, multiline, last }) {
  return (
    <View style={[pStyles.pRow, !last && { borderBottomWidth: 1, borderBottomColor: border }]}>
      <Text style={[pStyles.pLabel, { color: textMuted }]}>{label}</Text>
      <Text style={[pStyles.pValue, { color: textMain }]} numberOfLines={multiline ? 6 : 1}>{value}</Text>
    </View>
  );
}

const pStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  sheet:   { borderTopLeftRadius: 28, borderTopRightRadius: 28, maxHeight: '95%' },
  handle:  { width: 40, height: 4, borderRadius: 2, backgroundColor: 'rgba(150,150,150,0.4)', alignSelf: 'center', marginTop: 12, marginBottom: 0 },
  header:  { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1 },
  closeBtn:{ width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center' },
  title:   { fontSize: 18, fontWeight: '800' },
  sub:     { fontSize: 11, marginTop: 2 },
  scroll:  { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 },
  infoCard:      { borderRadius: 12, borderWidth: 1, padding: 14, marginBottom: 10 },
  infoCardTitle: { fontSize: 10, fontWeight: '800', letterSpacing: 0.7, marginBottom: 10 },
  pRow:   { flexDirection: 'row', alignItems: 'flex-start', gap: 8, paddingVertical: 8 },
  pLabel: { fontSize: 12, fontWeight: '600', width: 96, paddingTop: 1, flexShrink: 0 },
  pValue: { fontSize: 13, fontWeight: '500', flex: 1 },
  feeRow:  { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, marginBottom: 10 },
  feeLabel:{ fontSize: 10, fontWeight: '800', letterSpacing: 0.6, marginBottom: 4 },
  feeAmt:  { fontSize: 24, fontWeight: '800' },
  partRow:  { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7 },
  partName: { flex: 1, fontSize: 13, fontWeight: '600' },
  partQty:  { fontSize: 12, fontWeight: '700' },
  sigCard:       { borderWidth: 1.5, borderRadius: 14, padding: 14, marginBottom: 8 },
  sigCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  sigCardTitle:  { fontSize: 14, fontWeight: '700', flex: 1 },
  reSignText:    { fontSize: 12, fontWeight: '700' },
  sigWrap:       { borderWidth: 1, borderRadius: 10, overflow: 'hidden', marginBottom: 8 },
  sigImage:      { width: '100%', height: 150 },
  signBtn:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, paddingVertical: 16, marginBottom: 8 },
  signBtnText:   { color: '#fff', fontSize: 15, fontWeight: '800' },
  sigCaption:    { fontSize: 11 },
  footer:       { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingVertical: 14, borderTopWidth: 1 },
  shareBtn:     { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, borderWidth: 1.5, paddingVertical: 14 },
  shareBtnText: { fontSize: 13, fontWeight: '700' },
  printBtn:     { flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#3B82F6', borderRadius: 12, paddingVertical: 14 },
  printBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
});

// ─────────────────────────────────────────────────────────────
// ServiceSummarySheet — owns sig state + SignaturePad at top level
// ─────────────────────────────────────────────────────────────
export default function ServiceSummarySheet({ visible, ticket, onClose, onSignatureConfirm }) {
  const { isDark } = useTheme();

  // Signature state lives HERE — at the top level, never inside a nested Modal
  const [sigUri,          setSigUri]          = useState(null);
  const [showSigPad,      setShowSigPad]      = useState(false);
  const [showPrintPreview, setShowPrintPreview] = useState(false);

  // Sync sig from ticket when sheet opens
  React.useEffect(() => {
    if (visible) setSigUri(ticket?.signatureUri || null);
  }, [visible, ticket?.signatureUri]);

  if (!ticket) return null;

  const bgSheet  = isDark ? '#0F1A2E' : '#F8FAFC';
  const cardBg   = isDark ? '#1A2640' : '#FFFFFF';
  const border   = isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)';
  const textMain = isDark ? '#F8FAFC' : '#0F172A';
  const textMuted= isDark ? '#94A3B8' : '#64748B';
  const green    = '#10B981';
  const blue     = '#3B82F6';
  const amber    = '#F59E0B';

  const usedParts  = (ticket.partsRequests || []).flatMap(r => (r.parts || []).filter(p => p.usedOnSite));
  const usedBackup = (ticket.backupParts   || []).filter(p => p.usedOnSite);
  const allUsed    = [...usedBackup, ...usedParts];

  // All parts in one flat list (backup + requisitioned)
  const backupParts = ticket.backupParts || [];
  const reqParts    = (ticket.partsRequests || []).flatMap(r => r.parts || []);

  const handleSigConfirm = (uri) => {
    setShowSigPad(false);
    setSigUri(uri);                            // update immediately in this component's state
    if (onSignatureConfirm) onSignatureConfirm(uri);
  };

  return (
    <>
      {/* ── Main Summary Modal ── */}
      <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
        <View style={styles.overlay}>
          <View style={[styles.sheet, { backgroundColor: bgSheet }]}>
            <View style={[styles.handle, { backgroundColor: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.15)' }]} />

            <View style={styles.topRow}>
              <View style={{ flex: 1 }}>
                <View style={[styles.doneBadge, { backgroundColor: 'rgba(16,185,129,0.15)', borderColor: 'rgba(16,185,129,0.35)' }]}>
                  <Ionicons name="checkmark-circle" size={14} color={green} />
                  <Text style={[styles.doneBadgeText, { color: green }]}>SERVICE COMPLETED</Text>
                </View>
                <Text style={[styles.sheetTitle, { color: textMain }]}>Service Summary</Text>
                <Text style={[styles.ticketNo, { color: textMuted }]}>{ticket.ticketNo} · {ticket.clientName}</Text>
              </View>
              <TouchableOpacity style={[styles.closeBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }]} onPress={onClose}>
                <Ionicons name="close" size={18} color={textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scroll} style={{ flex: 1 }}>

              {/* Findings */}
              <SectionCard title="Service Findings" icon="document-text-outline" iconColor={blue} cardBg={cardBg} border={border} textMain={textMain}>
                {ticket.diagnosticDone ? (
                  <View style={[styles.diagRow, { backgroundColor: isDark ? 'rgba(99,102,241,0.10)' : 'rgba(99,102,241,0.06)', borderColor: 'rgba(99,102,241,0.25)' }]}>
                    <Ionicons name="pulse-outline" size={16} color="#6366F1" />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.diagLabel, { color: '#6366F1' }]}>Diagnostic Done</Text>
                      <Text style={[styles.findingsText, { color: textMain, fontSize: 13 }]}>{ticket.diagnosticDone}</Text>
                    </View>
                  </View>
                ) : null}
                <Text style={[styles.findingsLabel, { color: textMuted }]}>Findings</Text>
                <Text style={[styles.findingsText, { color: textMain }]}>{ticket.serviceFindings || 'No findings recorded.'}</Text>
                {!!ticket.recommendation && (
                  <>
                    <Text style={[styles.findingsLabel, { color: amber, marginTop: 10 }]}>Recommendation</Text>
                    <Text style={[styles.findingsText, { color: textMain }]}>{ticket.recommendation}</Text>
                  </>
                )}
              </SectionCard>

              {/* Parts — all in one card, backup + requisitioned together */}
              {(backupParts.length > 0 || reqParts.length > 0) && (
                <SectionCard title={`Parts Used On-Site (${allUsed.length})`} icon="construct-outline" iconColor={amber} cardBg={cardBg} border={border} textMain={textMain}>
                  {allUsed.length === 0
                    ? <Text style={[styles.emptyText, { color: textMuted }]}>No parts marked as used yet</Text>
                    : allUsed.map((p, i) => (
                      <View key={i} style={[styles.partRow, i < allUsed.length - 1 && { borderBottomWidth: 1, borderBottomColor: border }]}>
                        <Ionicons name="checkmark-circle" size={14} color={green} />
                        <Text style={[styles.partName, { color: textMain }]}>{p.name}</Text>
                        {p.qty && <Text style={[styles.partQty, { color: textMuted }]}>×{p.qty}</Text>}
                      </View>
                    ))
                  }
                </SectionCard>
              )}

              {/* Budget */}
              {(ticket.budgetRequests || []).length > 0 && (
                <SectionCard title="Budget Requests" icon="cash-outline" iconColor={blue} cardBg={cardBg} border={border} textMain={textMain}>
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

              {/* Fee */}
              <View style={[styles.feeCard, { backgroundColor: 'rgba(16,185,129,0.12)', borderColor: 'rgba(16,185,129,0.3)' }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.feeLabel, { color: green }]}>
                    {ticket.feeType === 'warranty' ? 'WARRANTY' : ticket.feeType === 'no_fee' ? 'NO SERVICE FEE' : 'SERVICE FEE'}
                  </Text>
                  <Text style={[styles.feeAmount, { color: textMain }]}>
                    {ticket.feeType === 'warranty' ? 'Warranty' : ticket.feeType === 'no_fee' ? 'Free of charge'
                      : `₱${parseFloat(ticket.serviceFee || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`}
                  </Text>
                </View>
                <Ionicons name={ticket.feeType === 'warranty' ? 'shield-checkmark' : ticket.feeType === 'no_fee' ? 'gift' : 'cash'} size={32} color={green} style={{ opacity: 0.6 }} />
              </View>

              {/* Technician */}
              <SectionCard title="Service Personnel" icon="person-outline" iconColor={blue} cardBg={cardBg} border={border} textMain={textMain}>
                <InfoLine label="Technician" value={ticket.closedBy || '—'} textMain={textMain} textMuted={textMuted} />
                <InfoLine label="Arrival"    value={ticket.arrivalLocation || '—'} textMain={textMain} textMuted={textMuted} />
                <InfoLine label="Closed"     value={ticket.closedLocation || '—'}  textMain={textMain} textMuted={textMuted} last />
              </SectionCard>

              {/* ── Client Signature (visible directly on summary) ── */}
              <View style={[styles.sigCard, {
                backgroundColor: cardBg,
                borderColor: sigUri ? 'rgba(16,185,129,0.45)' : 'rgba(59,130,246,0.45)',
              }]}>
                <View style={styles.sigCardHeader}>
                  <Ionicons name="create-outline" size={16} color={sigUri ? green : blue} />
                  <Text style={[styles.sigCardTitle, { color: textMain }]}>Client Signature</Text>
                  {sigUri && (
                    <TouchableOpacity onPress={() => setShowSigPad(true)}>
                      <Text style={[styles.reSignText, { color: blue }]}>Re-sign</Text>
                    </TouchableOpacity>
                  )}
                </View>

                {sigUri ? (
                  <View style={[styles.sigWrap, { borderColor: border, backgroundColor: '#fff' }]}>
                    <Image source={{ uri: sigUri }} style={styles.sigImage} resizeMode="contain" />
                  </View>
                ) : (
                  <TouchableOpacity
                    style={[styles.signBtn, { backgroundColor: blue }]}
                    onPress={() => setShowSigPad(true)}
                    activeOpacity={0.85}
                  >
                    <Ionicons name="create-outline" size={18} color="#fff" />
                    <Text style={styles.signBtnText}>Client Signs Here</Text>
                  </TouchableOpacity>
                )}
                <Text style={[styles.sigCaption, { color: textMuted }]}>
                  × Client acknowledges service completion
                </Text>
              </View>

              <View style={{ height: 16 }} />
            </ScrollView>

            <View style={[styles.footer, { borderTopColor: border }]}>
              <TouchableOpacity style={[styles.doneBtn, { borderColor: border }]} onPress={onClose} activeOpacity={0.8}>
                <Ionicons name="checkmark" size={18} color={green} />
                <Text style={[styles.doneBtnText, { color: green }]}>Done</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.signPrintBtn} onPress={() => setShowPrintPreview(true)} activeOpacity={0.85}>
                <Ionicons name="print-outline" size={18} color="#fff" />
                <Text style={styles.signPrintBtnText}>Print Preview</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── Print Preview Modal — receives sigUri as prop ── */}
      <PrintPreviewModal
        visible={showPrintPreview}
        ticket={ticket}
        sigUri={sigUri}
        onRequestSign={() => setShowSigPad(true)}   // tells top level to open sig pad
        onClose={() => setShowPrintPreview(false)}
      />

      {/* ── SignaturePad — at the very top level, NOT inside any Modal ── */}
      <SignaturePad
        visible={showSigPad}
        onConfirm={handleSigConfirm}
        onCancel={() => setShowSigPad(false)}
      />
    </>
  );
}

function SectionCard({ title, icon, iconColor, cardBg, border, textMain, children }) {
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
  sheet:    { borderTopLeftRadius: 28, borderTopRightRadius: 28, flex: 1, maxHeight: '94%', paddingTop: 12 },
  handle:   { width: 40, height: 4, borderRadius: 2, alignSelf: 'center', marginBottom: 16 },
  topRow:   { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: 20, marginBottom: 14, gap: 12 },
  doneBadge:     { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', borderWidth: 1, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 4, marginBottom: 6 },
  doneBadgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  sheetTitle:    { fontSize: 22, fontWeight: '800' },
  ticketNo:      { fontSize: 12, marginTop: 2 },
  closeBtn:      { width: 34, height: 34, borderRadius: 17, justifyContent: 'center', alignItems: 'center' },
  scroll: { paddingHorizontal: 20, paddingBottom: 8 },
  diagRow:       { flexDirection: 'row', alignItems: 'flex-start', gap: 8, borderWidth: 1, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, marginBottom: 10 },
  diagLabel:     { fontSize: 11, fontWeight: '800', letterSpacing: 0.4, marginBottom: 3 },
  findingsLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 0.5, marginBottom: 4 },
  findingsText:  { fontSize: 14, lineHeight: 21 },
  emptyText:     { fontSize: 13, fontStyle: 'italic' },
  partRow:   { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 9 },
  partName:  { flex: 1, fontSize: 13, fontWeight: '600' },
  partQty:   { fontSize: 13, fontWeight: '700' },
  budgetRow:     { flexDirection: 'row', alignItems: 'center', paddingVertical: 9 },
  budgetPurpose: { fontSize: 13, fontWeight: '600' },
  budgetMeta:    { fontSize: 11, marginTop: 2 },
  budgetAmt:     { fontSize: 15, fontWeight: '800' },
  feeCard:   { flexDirection: 'row', alignItems: 'center', borderRadius: 14, padding: 16, marginBottom: 12, borderWidth: 1 },
  feeLabel:  { fontSize: 10, fontWeight: '800', letterSpacing: 0.7, marginBottom: 4 },
  feeAmount: { fontSize: 30, fontWeight: '800' },
  footer:        { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingVertical: 14, borderTopWidth: 1 },
  doneBtn:       { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, borderWidth: 1.5, paddingVertical: 14 },
  doneBtnText:   { fontSize: 13, fontWeight: '700' },
  signPrintBtn:  { flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#3B82F6', borderRadius: 12, paddingVertical: 14 },
  signPrintBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  // Signature card (on main summary sheet)
  sigCard:       { borderWidth: 1.5, borderRadius: 14, padding: 14, marginBottom: 12 },
  sigCardHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  sigCardTitle:  { fontSize: 14, fontWeight: '700', flex: 1 },
  reSignText:    { fontSize: 12, fontWeight: '700' },
  sigWrap:       { borderWidth: 1, borderRadius: 10, overflow: 'hidden', marginBottom: 8 },
  sigImage:      { width: '100%', height: 150 },
  signBtn:       { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, paddingVertical: 16, marginBottom: 8 },
  signBtnText:   { color: '#fff', fontSize: 15, fontWeight: '800' },
  sigCaption:    { fontSize: 11 },
});
