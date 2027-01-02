/**
 * ServiceSummarySheet — service report after Mark as Done.
 *
 * Flow:
 *  1. Summary sheet — all service details. No inline signature capture.
 *  2. "Send Email" → opens PrintPreviewModal where the report PDF (with client
 *     signature) is emailed via the device's native share/email sheet.
 *  3. PrintPreviewModal also has Share PDF and Print buttons.
 */
import React, { useState, useEffect } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Modal, Image, ActivityIndicator, Platform, Alert, TextInput,
} from 'react-native';

// The first demo's e-sign server, used only in the demo without a portal. With a portal the
// portal sends the email and keeps the signature (/api/scheduler/sign-requests).
const ESIGN_BASE_URL = 'https://esign-server.vercel.app';
import { INSTALLED, PORTAL_URL, photosWithImages, portalFetch } from '../utils/portal';
import { IOS } from '../utils/pwa';
import { PHOTO_LABEL, peso, photosOf, priceLabel, priceRows, pricesOutdated, pricingOf, totalText } from '../utils/pricing';
import Sr2Card from './Sr2Card';
import { feeLabel, hasFee, serviceText, backupPartsOf } from '../utils/reports';
import { Ionicons } from '@expo/vector-icons';
import { SvgXml } from 'react-native-svg';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';
import { useTheme } from '../context/ThemeContext';
import { useTickets } from '../context/TicketContext';

/** Formats any signature URI (SVG/PNG data URI or local path) into a base64 SVG/PNG data URI for <Image> component */
function formatSigUri(uri) {
  if (!uri) return null;
  if (uri.startsWith('data:image/svg+xml;base64,') || uri.startsWith('data:image/png;base64,')) {
    return uri;
  }
  if (uri.startsWith('data:image/svg+xml')) {
    try {
      const rawSvg = decodeURIComponent(uri.replace(/^data:image\/svg\+xml;(charset=utf-8,)?/, ''));
      let b64;
      if (typeof btoa === 'function') {
        b64 = btoa(unescape(encodeURIComponent(rawSvg)));
      } else if (typeof Buffer !== 'undefined') {
        b64 = Buffer.from(rawSvg).toString('base64');
      }
      if (b64) return 'data:image/svg+xml;base64,' + b64;
    } catch (e) {
      return uri.replace(/#/g, '%23');
    }
  }
  return uri;
}

/** Extracts raw <svg> XML string for direct inline embedding in HTML print view or SvgXml component */
function getRawSvg(uri) {
  if (!uri) return null;
  if (uri.startsWith('data:image/svg+xml')) {
    try {
      if (uri.includes(';base64,')) {
        const b64 = uri.split(';base64,')[1];
        if (typeof atob === 'function') {
          return decodeURIComponent(escape(atob(b64)));
        } else if (typeof Buffer !== 'undefined') {
          return Buffer.from(b64, 'base64').toString('utf8');
        }
      } else {
        return decodeURIComponent(uri.replace(/^data:image\/svg\+xml;(charset=utf-8,)?/, ''));
      }
    } catch (e) {
      console.warn('Failed to extract raw SVG:', e);
    }
  }
  return null;
}

/** Ticket text made safe for the report HTML: on web that HTML is written into a same-origin iframe,
 *  so markup in a field must show as text, not run with the portal session. */
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Signature display component — renders SVG natively using SvgXml or falls back to <Image> */
function SignatureImage({ uri, style, resizeMode = 'contain' }) {
  if (!uri) return null;
  const rawSvg = getRawSvg(uri);
  if (rawSvg) {
    return (
      <View style={[style, { justifyContent: 'center', alignItems: 'center', overflow: 'hidden' }]}>
        <SvgXml xml={rawSvg} width="100%" height="100%" />
      </View>
    );
  }
  const formatted = formatSigUri(uri);
  return <Image source={{ uri: formatted }} style={style} resizeMode={resizeMode} />;
}

// ─────────────────────────────────────────────────────────────
// PrintPreviewModal — always white/light document view.
// Header: title + ticket info. Footer: Send Email | Share PDF | Print | Close
// ─────────────────────────────────────────────────────────────
function PrintPreviewModal({ visible, ticket, sigUri, onClose }) {
  const [printing,  setPrinting]  = useState(false);
  const [sharing,   setSharing]   = useState(false);
  const [emailing,  setEmailing]  = useState(false);
  const [sigBase64, setSigBase64] = useState(null);
  const [pics,      setPics]      = useState([]); // the report's pictures with their JPEG inside, loaded when it opens
  const photoIds = photosOf(ticket || {}).map(p => p.id).join();
  useEffect(() => {
    if (!visible) return undefined;
    let open = true;
    setPics(null);
    photosWithImages(ticket.id, photosOf(ticket)).then(list => { if (open) setPics(list); });
    return () => { open = false; };
  }, [visible, photoIds]);

  // Convert local file URI → base64 data URL so it renders in web/print
  useEffect(() => {
    if (!sigUri) { setSigBase64(null); return; }
    if (sigUri.startsWith('data:')) {
      setSigBase64(formatSigUri(sigUri));
      return;
    }
    (async () => {
      try {
        const b64 = await FileSystem.readAsStringAsync(sigUri, { encoding: FileSystem.EncodingType.Base64 });
        setSigBase64(`data:image/png;base64,${b64}`);
      } catch {
        setSigBase64(formatSigUri(sigUri)); // fallback to raw formatted uri
      }
    })();
  }, [sigUri]);
  const green = '#10B981';
  const blue  = '#3B82F6';

  if (!ticket) return null;
  // Signed, but the signature is not on this phone (yet): the report never says "No signature" then.
  const signedNote = ticket.signedAt && `Signed by the client on ${new Date(ticket.signedAt).toLocaleString('en-PH', { year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })}. The signature is kept in the ES Print portal.`;

  const usedParts  = (ticket.partsRequests || []).flatMap(r => (r.parts || []).filter(p => p.usedOnSite));
  const usedBackup = (ticket.backupParts   || []).filter(p => p.usedOnSite);
  const allUsed    = [...usedBackup, ...usedParts];

  const buildHtml = () => {
    const closedAt = ticket.closedAt
      ? new Date(ticket.closedAt).toLocaleString('en-PH', { year:'numeric', month:'long', day:'numeric', hour:'2-digit', minute:'2-digit' }) : '—';
    const diagRow = ticket.diagnosticDone
      ? `<tr><td>Diagnostic Done</td><td>${esc(ticket.diagnosticDone)}</td></tr>` : '';
    const findingsRow = `<tr><td>Action</td><td>${esc(ticket.serviceFindings || 'No action recorded.')}</td></tr>`;
    const recRow = ticket.recommendation
      ? `<tr><td>Recommendation</td><td>${esc(ticket.recommendation)}</td></tr>` : '';

    const partsRows = allUsed.length > 0
      ? allUsed.map(p => `<tr><td>${esc(p.name)}</td><td style="text-align:center">${esc(p.qty || '—')}</td></tr>`).join('')
      : '<tr><td colspan="2" style="text-align:center;color:#888">No parts used</td></tr>';
    const budgetRows = (ticket.budgetRequests || []).length > 0
      ? ticket.budgetRequests.map(b => `<tr><td>${esc(b.purpose)}</td><td>₱${parseFloat(b.amount).toFixed(2)}</td><td>${esc(b.status)}</td></tr>`).join('')
      : '<tr><td colspan="3" style="text-align:center;color:#888">No budget requests</td></tr>';

    // On web the client's SVG goes in an <img>, where it can't run script; inlined it would run in the
    // app's origin. Phones keep it inline (expo-print's own WebView, JavaScript off, away from the session).
    const sigBlock = (uri) => {
      const rawSvg = Platform.OS !== 'web' && getRawSvg(uri);
      const formattedSig = formatSigUri(uri);
      return rawSvg
        ? `<div style="width:280px;height:110px;border:1px solid #ccc;border-radius:6px;background:#fff;margin-top:8px;display:flex;align-items:center;justify-content:center;overflow:hidden">${rawSvg}</div>`
        : formattedSig
          ? `<img src="${esc(formattedSig)}" style="width:280px;height:110px;border:1px solid #ccc;border-radius:6px;object-fit:contain;background:#fff;margin-top:8px;display:block"/>`
          : `<p style="color:#888;font-style:italic;margin-top:8px">${esc(signedNote || 'No signature captured')}</p>`;
    };
    const sigHtml = sigBlock(sigUri || sigBase64);
    const arrivalHtml = ticket.arrivalNote || ticket.arrivalSignature
      ? '<h2>On Arrival</h2>'
        + (ticket.arrivalNote ? `<p style="margin:8px 0 0 0;font-size:11px;font-weight:600;color:#64748B">SR 2</p><p style="white-space:pre-wrap;margin:2px 0 0 0">${esc(ticket.arrivalNote)}</p>` : '')
        + (ticket.arrivalSignature ? `${sigBlock(ticket.arrivalSignature)}<p class="sig-label">× Client acknowledged the technician's arrival</p>` : '')
      : '';

    // The final prices (SR 2) take the place of the parts used and the service fee.
    const pricing = pricingOf(ticket);
    const right = (v) => `<td style="text-align:right">${esc(v)}</td>`;
    const pricesHtml = pricing ? `<h2>Parts and Service</h2>
<table><tr><th>Description</th><th style="text-align:right">Qty</th><th style="text-align:right">Unit Price</th><th style="text-align:right">Amount</th></tr>
${pricing.lines.map(l => `<tr><td>${esc(l.name)}</td>${right(l.qty)}${right(peso(l.price))}${right(peso(l.qty * l.price))}</tr>`).join('')}
<tr><td>Service${pricing.service || !serviceText(ticket) ? '' : ` (${esc(serviceText(ticket))})`}</td>${right('')}${right('')}${right(peso(pricing.service))}</tr>
${priceRows(pricing).map(([k, v], i) => `<tr><td colspan="3" style="text-align:right${i === 2 ? ';font-weight:700;color:#0f172a' : ''}">${esc(k)}</td><td style="text-align:right${i === 2 ? ';font-weight:700;font-size:15px' : ''}">${esc(v)}</td></tr>`).join('')}
</table><p class="sig-label">${esc(priceLabel(pricing))}</p>` : '';
    const picsHtml = pics?.length ? `<h2 style="page-break-before:always">Attachments</h2>${pics.map(p => `<div class="pic"><p class="sig-label">${esc(PHOTO_LABEL[p.kind])}${p.by ? ` · ${esc(p.by)}` : ''}</p>
${p.image ? `<img src="${esc(p.image)}"/>` : '<p style="color:#888;font-style:italic">This picture could not be loaded.</p>'}</div>`).join('')}` : '';

    const feeDisplay = feeLabel(ticket);
    const feeNote = ticket.feeType === 'warranty' ? 'Covered under warranty'
      : ticket.feeType === 'no_fee' ? 'No charge applied' : 'Total service charge';
    return `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<style>
@media print {
  @page { margin: 12mm; size: portrait; }
  body { margin: 0; padding: 0; background: #fff; }
}
body{font-family:Arial,sans-serif;font-size:13px;color:#1a1a2e;margin:0;padding:24px;background:#fff}
h1{font-size:20px;color:#0f172a;margin:0 0 4px 0}
h2{font-size:12px;color:#3B82F6;border-bottom:2px solid #e2e8f0;padding-bottom:4px;margin-top:22px;margin-bottom:0;text-transform:uppercase;letter-spacing:0.5px;page-break-after:avoid}
.badge{display:inline-block;background:#dcfce7;color:#166534;border-radius:20px;padding:2px 12px;font-size:11px;font-weight:700;margin-bottom:4px}
.meta{color:#64748b;font-size:12px;margin:2px 0 16px 0}
table{width:100%;border-collapse:collapse;margin-top:8px}
th{background:#f1f5f9;text-align:left;padding:8px 10px;font-size:11px;color:#475569}
td{padding:7px 10px;border-bottom:1px solid #f1f5f9;font-size:12px;vertical-align:top}
td:first-child{color:#64748b;width:38%}
.fee-box{background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:14px 18px;margin-top:8px}
.fee-amount{font-size:28px;font-weight:800;color:#166534}
.fee-note{color:#166534;font-size:12px;margin-top:2px}
.sig-label{font-size:11px;color:#94a3b8;margin-top:6px}
.pic{page-break-inside:avoid;margin-top:10px}
.pic img{display:block;max-width:100%;max-height:225mm;border:1px solid #e2e8f0;border-radius:6px}
.doc-footer{margin-top:36px;border-top:1px solid #e2e8f0;padding-top:12px;color:#94a3b8;font-size:11px;text-align:center}
</style></head><body>
<h1>SERVICE REPORT</h1>
<span class="badge">COMPLETED</span>
<p class="meta">Ticket: <strong>${esc(ticket.ticketNo)}</strong> &nbsp;|&nbsp; Closed: ${closedAt}</p>
<h2>Client Information</h2>
<table>
  <tr><td>Client</td><td><strong>${esc(ticket.clientName)}</strong></td></tr>
  ${ticket.contactPerson ? `<tr><td>Contact Person</td><td>${esc(ticket.contactPerson)}</td></tr>` : ''}
  <tr><td>Phone</td><td>${esc(ticket.clientContact || '—')}</td></tr>
  <tr><td>Address</td><td>${esc(ticket.clientAddress || '—')}</td></tr>
  <tr><td>Equipment</td><td>${esc(ticket.productModel || '—')} S/N: ${esc(ticket.serialNo || '—')}</td></tr>
  <tr><td>Concern</td><td>${esc(ticket.concernType || '—')}</td></tr>
</table>
<h2>Service Findings</h2>
<table>
  ${diagRow}
  ${findingsRow}
  ${recRow}
</table>
${pricesHtml || `<h2>Parts Used On-Site</h2>
<table><tr><th>Part Name</th><th style="text-align:center">Qty</th></tr>${partsRows}</table>`}
<h2>Budget Requests</h2>
<table><tr><th>Purpose</th><th>Amount</th><th>Status</th></tr>${budgetRows}</table>
${hasFee(ticket) && !pricing ? `<h2>Service Fee</h2>
<div class="fee-box"><div class="fee-amount">${esc(feeDisplay)}</div><div class="fee-note">${feeNote}</div></div>` : ''}
${arrivalHtml}
<h2>Client Signature</h2>
${sigHtml}
<p class="sig-label">× Client acknowledged service completion</p>
<h2>Service Personnel</h2>
<table>
  <tr><td>Technician</td><td>${esc(ticket.closedBy || '—')}</td></tr>
  <tr><td>Arrival Location</td><td>${esc(ticket.arrivalLocation || '—')}</td></tr>
  <tr><td>Closed Location</td><td>${esc(ticket.closedLocation || '—')}</td></tr>
</table>
<div class="doc-footer">ES PRINT Technical Support | Report generated ${new Date().toLocaleString('en-PH')}</div>
${picsHtml}
</body></html>`;
  };

  const handlePrint = async () => {
    setPrinting(true);
    try {
      if (Platform.OS === 'web' && typeof document !== 'undefined') {
        // It stays until the next print: an iPhone reads the pages again after a printer is picked.
        document.getElementById('fse-print')?.remove();
        const iframe = document.createElement('iframe');
        iframe.id = 'fse-print';
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        document.body.appendChild(iframe);
        const doc = iframe.contentWindow.document;
        doc.open();
        doc.write(buildHtml());
        doc.close();
        await Promise.all([...doc.images].map(img => img.decode().catch(() => {})));
        iframe.contentWindow.focus();
        setTimeout(() => iframe.contentWindow?.print(), 300);
      } else {
        await Print.printAsync({ html: buildHtml() });
      }
    } catch (e) {
      console.warn('Print error:', e);
    } finally {
      setPrinting(false);
    }
  };

  const handleShare = async () => {
    setSharing(true);
    try {
      const { uri } = await Print.printToFileAsync({ html: buildHtml() });
      await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `Service Report — ${ticket.ticketNo}` });
    } catch (e) { console.warn('Share error:', e); }
    finally      { setSharing(false); }
  };

  const handleEmail = async () => {
    setEmailing(true);
    try {
      const { uri } = await Print.printToFileAsync({ html: buildHtml() });
      // Share as PDF — user picks their email app from the native share sheet
      await Sharing.shareAsync(uri, {
        mimeType: 'application/pdf',
        dialogTitle: `Email Service Report — ${ticket.ticketNo}`,
        UTI: 'com.adobe.pdf',
      });
    } catch (e) { console.warn('Email error:', e); }
    finally      { setEmailing(false); }
  };

  const closedAt = ticket.closedAt
    ? new Date(ticket.closedAt).toLocaleString('en-PH', { month: 'long', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={pStyles.overlay}>
        <View style={pStyles.sheet}>

          {/* Header with Title & Close X */}
          <View style={pStyles.header}>
            <View style={{ flex: 1 }}>
              <Text style={pStyles.title}>SERVICE REPORT</Text>
              <Text style={pStyles.sub}>{ticket.ticketNo} · {closedAt}</Text>
            </View>
            <TouchableOpacity style={pStyles.closeBtn} onPress={onClose} activeOpacity={0.7}>
              <Ionicons name="close" size={18} color="#64748B" />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={pStyles.scroll} style={{ flex: 1 }}>

            {/* Client info */}
            <View style={pStyles.infoCard}>
              <Text style={pStyles.sectionTitle}>CLIENT INFORMATION</Text>
              <PRow label="Client"    value={ticket.clientName} />
              {ticket.contactPerson && <PRow label="Contact" value={ticket.contactPerson} />}
              <PRow label="Phone"     value={ticket.clientContact || '—'} />
              <PRow label="Address"   value={ticket.clientAddress || '—'} />
              <PRow label="Equipment" value={`${ticket.productModel || '—'} · ${ticket.serialNo || '—'}`} />
              <PRow label="Concern"   value={ticket.concernType || '—'} last />
            </View>

            {/* Findings */}
            <View style={pStyles.infoCard}>
              <Text style={pStyles.sectionTitle}>SERVICE FINDINGS</Text>
              {ticket.diagnosticDone ? <PRow label="Diagnostic" value={ticket.diagnosticDone} /> : null}
              <PRow label="Action" value={ticket.serviceFindings || '—'} multiline />
              {ticket.recommendation
                ? <PRow label="Recommendation" value={ticket.recommendation} multiline last />
                : null}
            </View>

            {/* The final prices (SR 2), or the parts used while they are not checked yet */}
            {!!pricingOf(ticket) && (
              <View style={pStyles.infoCard}>
                <Text style={pStyles.sectionTitle}>PARTS AND SERVICE</Text>
                {pricingOf(ticket).lines.map(l => <PRow key={l.name} label={`${l.name} × ${l.qty}`} value={peso(l.qty * l.price)} />)}
                <PRow label="Service" value={peso(pricingOf(ticket).service)} />
                {priceRows(pricingOf(ticket)).map(([k, v], i) => <PRow key={k} label={k} value={v} last={i === 2} />)}
              </View>
            )}
            {!pricingOf(ticket) && allUsed.length > 0 && (
              <View style={pStyles.infoCard}>
                <Text style={pStyles.sectionTitle}>PARTS USED ON-SITE</Text>
                {allUsed.map((p, i) => (
                  <View key={i} style={[pStyles.partRow, i < allUsed.length - 1 && pStyles.rowBorder]}>
                    <Ionicons name="checkmark-circle" size={13} color={green} />
                    <Text style={pStyles.partName}>{p.name}</Text>
                    {p.qty ? <Text style={pStyles.partQty}>×{p.qty}</Text> : null}
                  </View>
                ))}
              </View>
            )}

            {/* Fee: in the prices once they are checked */}
            {hasFee(ticket) && !pricingOf(ticket) && (
              <View style={pStyles.feeCard}>
                <View>
                  <Text style={[pStyles.feeLabel, { color: green }]}>
                    {ticket.feeType === 'warranty' ? 'WARRANTY' : ticket.feeType === 'no_fee' ? 'NO SERVICE FEE' : 'SERVICE FEE'}
                  </Text>
                  <Text style={pStyles.feeAmt}>
                    {ticket.feeType === 'warranty' ? 'Warranty' : ticket.feeType === 'no_fee' ? 'Free'
                      : `₱${parseFloat(ticket.serviceFee || 0).toLocaleString('en-PH', { minimumFractionDigits: 2 })}`}
                  </Text>
                </View>
                <Ionicons
                  name={ticket.feeType === 'warranty' ? 'shield-checkmark' : ticket.feeType === 'no_fee' ? 'gift' : 'cash'}
                  size={28} color={green} style={{ opacity: 0.35 }}
                />
              </View>
            )}

            {(!!ticket.arrivalNote || !!ticket.arrivalSignature) && (
              <View style={pStyles.infoCard}>
                <Text style={pStyles.sectionTitle}>ON ARRIVAL</Text>
                {!!ticket.arrivalNote && <Text style={pStyles.pLabel}>SR 2</Text>}
                {!!ticket.arrivalNote && <Text style={pStyles.pValue}>{ticket.arrivalNote}</Text>}
                {!!ticket.arrivalSignature && (
                  <View style={[pStyles.sigWrap, { marginTop: 10 }]}>
                    <SignatureImage uri={ticket.arrivalSignature} style={pStyles.sigImage} />
                  </View>
                )}
                {!!ticket.arrivalSignature && <Text style={pStyles.sigCaption}>× Client acknowledged the technician's arrival</Text>}
              </View>
            )}

            {/* Technician */}
            <View style={pStyles.infoCard}>
              <Text style={pStyles.sectionTitle}>SERVICE PERSONNEL</Text>
              <PRow label="Technician" value={ticket.closedBy || '—'} />
              <PRow label="Arrival"    value={ticket.arrivalLocation || '—'} multiline />
              <PRow label="Closed At"  value={ticket.closedLocation || '—'} multiline last />
            </View>

            {/* Signature */}
            <View style={[pStyles.infoCard, { borderColor: sigBase64 ? 'rgba(16,185,129,0.35)' : 'rgba(0,0,0,0.08)' }]}>
              <Text style={pStyles.sectionTitle}>CLIENT SIGNATURE</Text>
              {sigBase64 ? (
                <View style={pStyles.sigWrap}>
                  <SignatureImage uri={sigBase64} style={pStyles.sigImage} resizeMode="contain" />
                </View>
              ) : signedNote ? <Text style={pStyles.sigCaption}>{signedNote} Open this report again with signal to see it here.</Text> : (
                <View style={pStyles.sigEmptyBox}>
                  <Text style={pStyles.sigEmptyLine}>_________________________________</Text>
                  <Text style={pStyles.sigEmptyLabel}>Client Signature over Printed Name</Text>
                </View>
              )}
              <Text style={pStyles.sigCaption}>× Client acknowledges service completion</Text>
            </View>

            {(!pics || pics.length > 0) && (
              <View style={pStyles.infoCard}>
                <Text style={pStyles.sectionTitle}>ATTACHMENTS</Text>
                {!pics && <ActivityIndicator size="small" color={blue} />}
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {(pics || []).map(p => (
                    <View key={p.id} style={{ width: 96 }}>
                      {p.image
                        ? <Image source={{ uri: p.image }} style={{ width: 96, height: 96, borderRadius: 8 }} />
                        : <Text style={pStyles.sigCaption}>Could not be loaded</Text>}
                      <Text style={pStyles.sigCaption}>{PHOTO_LABEL[p.kind]}</Text>
                    </View>
                  ))}
                </View>
              </View>
            )}

            <View style={{ height: 16 }} />
          </ScrollView>

          {/* Footer buttons INSIDE the modal sheet — always visible */}
          <View style={pStyles.footer}>
            {/* On web expo-print makes no PDF file (it prints the app page), so only Print: its dialog has Save as PDF. */}
            {Platform.OS !== 'web' && (
              <>
                <TouchableOpacity style={pStyles.emailBtn} onPress={handleEmail} disabled={emailing || !pics} activeOpacity={0.8}>
                  {emailing
                    ? <ActivityIndicator size="small" color="#10B981" />
                    : <Ionicons name="mail-outline" size={18} color="#10B981" />}
                  <Text style={pStyles.emailBtnText}>Send Email</Text>
                </TouchableOpacity>
                <TouchableOpacity style={pStyles.shareBtn} onPress={handleShare} disabled={sharing || !pics} activeOpacity={0.8}>
                  {sharing
                    ? <ActivityIndicator size="small" color="#3B82F6" />
                    : <Ionicons name="share-outline" size={18} color="#3B82F6" />}
                  <Text style={pStyles.shareBtnText}>Share PDF</Text>
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity style={pStyles.printBtn} onPress={handlePrint} disabled={printing || !pics} activeOpacity={0.85}>
              {printing
                ? <ActivityIndicator size="small" color="#fff" />
                : <Ionicons name="print-outline" size={18} color="#fff" />}
              <Text style={pStyles.printBtnText}>Print</Text>
            </TouchableOpacity>
          </View>
          {IOS && INSTALLED && (
            <Text style={[pStyles.sigCaption, { textAlign: 'center', paddingHorizontal: 16, paddingBottom: 12 }]}>Nothing opens? Update the iPhone to iOS 27.3, or open this ticket in Safari and print it there.</Text>
          )}
        </View>
      </View>
    </Modal>
  );
}

function PRow({ label, value, multiline, last }) {
  return (
    <View style={[pStyles.pRow, !last && pStyles.rowBorder]}>
      <Text style={pStyles.pLabel}>{label}</Text>
      <Text style={pStyles.pValue} numberOfLines={multiline ? 8 : 2}>{value}</Text>
    </View>
  );
}

const pStyles = StyleSheet.create({
  overlay:     { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
  sheet:       { borderTopLeftRadius: 28, borderTopRightRadius: 28, flex: 1, maxHeight: '94%', backgroundColor: '#FFFFFF' },
  header:      { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 16, paddingBottom: 14, borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.08)' },
  closeBtn:    { width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.05)', justifyContent: 'center', alignItems: 'center' },
  title:       { fontSize: 18, fontWeight: '800', color: '#0F172A' },
  sub:         { fontSize: 11, marginTop: 2, color: '#64748B' },
  scroll:      { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 },
  infoCard:    { borderRadius: 12, borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)', padding: 14, marginBottom: 10, backgroundColor: '#F8FAFC' },
  sectionTitle:{ fontSize: 10, fontWeight: '800', letterSpacing: 0.7, marginBottom: 10, color: '#94A3B8' },
  pRow:        { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 8, gap: 8 },
  rowBorder:   { borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.06)' },
  pLabel:      { fontSize: 12, fontWeight: '600', width: 100, paddingTop: 1, flexShrink: 0, color: '#64748B' },
  pValue:      { fontSize: 13, fontWeight: '500', flex: 1, color: '#0F172A' },
  feeCard:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: 'rgba(16,185,129,0.25)', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 14, marginBottom: 10, backgroundColor: 'rgba(16,185,129,0.06)' },
  feeLabel:    { fontSize: 10, fontWeight: '800', letterSpacing: 0.6, marginBottom: 4 },
  feeAmt:      { fontSize: 26, fontWeight: '800', color: '#166534' },
  partRow:     { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 7 },
  partName:    { flex: 1, fontSize: 13, fontWeight: '600', color: '#0F172A' },
  partQty:     { fontSize: 12, fontWeight: '700', color: '#64748B' },
  sigWrap:        { borderWidth: 1, borderColor: 'rgba(0,0,0,0.08)', borderRadius: 10, overflow: 'hidden', marginTop: 4, marginBottom: 6, backgroundColor: '#fff' },
  sigImage:       { width: '100%', height: 150 },
  sigEmptyBox:    { borderWidth: 1.5, borderColor: 'rgba(0,0,0,0.10)', borderRadius: 8, marginTop: 4, marginBottom: 6, paddingVertical: 28, paddingHorizontal: 16, alignItems: 'center', backgroundColor: '#fff', borderStyle: 'dashed' },
  sigEmptyLine:   { fontSize: 22, color: '#CBD5E1', letterSpacing: 4, marginBottom: 6 },
  sigEmptyLabel:  { fontSize: 11, color: '#94A3B8' },
  sigCaption:     { fontSize: 11, color: '#94A3B8', marginTop: 4 },
  footer:         { flexDirection: 'row', gap: 10, paddingHorizontal: 16, paddingVertical: 14, backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: 'rgba(0,0,0,0.08)' },
  emailBtn:       { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, borderWidth: 1.5, borderColor: '#10B981', paddingVertical: 14 },
  emailBtnText:   { fontSize: 13, fontWeight: '700', color: '#10B981' },
  shareBtn:       { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, borderWidth: 1.5, borderColor: '#3B82F6', paddingVertical: 14 },
  shareBtnText:   { fontSize: 14, fontWeight: '700', color: '#3B82F6' },
  printBtn:       { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#3B82F6', borderRadius: 12, paddingVertical: 14 },
  printBtnText:   { color: '#fff', fontSize: 14, fontWeight: '800' },
});

// ─────────────────────────────────────────────────────────────
// ServiceSummarySheet — shows service summary + email/print report
// ─────────────────────────────────────────────────────────────
export default function ServiceSummarySheet({ visible, ticket, onClose }) {
  const { isDark } = useTheme();
  const { updateTicket } = useTickets();

  const [sigUri,           setSigUri]          = useState(null);
  const [showPrintPreview, setShowPrintPreview] = useState(false);
  const [sendingEmail,     setSendingEmail]     = useState(false);
  const [emailSent,        setEmailSent]        = useState(false);
  const [showEmailModal,   setShowEmailModal]   = useState(false);
  const [emailInput,       setEmailInput]       = useState('');
  const [pendingToken,     setPendingToken]     = useState(null);
  const [signedByClient,   setSignedByClient]   = useState(false);
  const pollRef = React.useRef(null);

  React.useEffect(() => {
    if (visible) {
      setSigUri(ticket?.signatureUri || null);
      setEmailSent(!!ticket?.esignToken);
      setSignedByClient(!!(ticket?.signatureUri || ticket?.signedAt));
      // Restore token from ticket so polling continues even after re-open
      setPendingToken(ticket?.signatureUri ? null : (ticket?.esignToken || null));
    } else {
      if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; }
    }
  }, [visible, ticket?.signatureUri, ticket?.signedAt, ticket?.esignToken]);

  // The client's signature as a data URL once they signed, else null.
  const fetchSignature = async (token) => {
    if (PORTAL_URL) {
      const data = await portalFetch(`/api/scheduler/sign-requests?job_id=${encodeURIComponent(ticket.id)}`);
      return data.request?.signature || null;
    }
    const data = await (await fetch(`${ESIGN_BASE_URL}/api/get-signature?token=${token}`)).json();
    return data.signed && data.signatureDataUrl ? data.signatureDataUrl : null;
  };

  // ── Poll for client signature every 30 seconds ────────────────
  React.useEffect(() => {
    // Only while the sheet is open: each opening starts a new 15-minute window (closing stops it). Also when the list
    // already says that the client signed: the signature itself is then not on this phone yet.
    if (!visible || sigUri || !(pendingToken || signedByClient)) return;
    // Each poll can renew the portal session, so an open sheet would keep the account signed in past the
    // portal's 60-minute idle rule: stop after 15 minutes (Check Now still works) and skip hidden web tabs.
    const stopAt = Date.now() + 15 * 60 * 1000;

    const poll = async () => {
      if (Date.now() > stopAt) { clearInterval(pollRef.current); pollRef.current = null; return; }
      if (Platform.OS === 'web' && document.hidden) return;
      try {
        const signature = await fetchSignature(pendingToken);
        if (signature) {
          // Client has signed — save to ticket and update UI
          clearInterval(pollRef.current);
          pollRef.current = null;
          setSigUri(signature);
          setSignedByClient(true);
          if (ticket?.id) {
            updateTicket(ticket.id, { signatureUri: signature }, null);
          }
          if (!signedByClient) Alert.alert(
            '✅ Client Signed!',
            `${ticket?.clientName || 'The client'} has signed the service report.`,
            [{ text: 'Great!' }]
          );
        }
      } catch (e) {
        // Silent fail — keep polling
      }
    };

    // Poll immediately then every 30 seconds
    poll();
    pollRef.current = setInterval(poll, 30000);
    return () => { if (pollRef.current) { clearInterval(pollRef.current); pollRef.current = null; } };
  }, [visible, pendingToken, signedByClient, sigUri]);

  if (!ticket) return null;

  // ── Early return AFTER all hooks ─────────────────────────────
  if (!ticket) return null;

  // ── Manual check now ─────────────────────────────────────────
  const handleCheckNow = async () => {
    const token = pendingToken || ticket?.esignToken;
    if (!token) return;
    try {
      const signature = await fetchSignature(token);
      if (signature) {
        setSigUri(signature);
        setSignedByClient(true);
        setPendingToken(null);
        updateTicket(ticket.id, { signatureUri: signature }, null);
        Alert.alert('✅ Client Signed!', `${ticket.clientName} has signed the service report.`, [{ text: 'Great!' }]);
      } else {
        Alert.alert('Not Yet Signed', 'The client has not signed yet. Try again later.', [{ text: 'OK' }]);
      }
    } catch {
      Alert.alert('Error', 'Could not check signature status.', [{ text: 'OK' }]);
    }
  };
  const handleSendEmail = () => {
    // The client signs what is sent: never a report with nothing in it.
    if (PORTAL_URL && !ticket.serviceFindings?.trim()) {
      Alert.alert('No action recorded', `This report has no Action, so the client would sign an empty report. Send it from the phone that closed this ticket, or ${Platform.OS === 'web' ? 'press Refresh on Home' : 'pull down to refresh'} once that phone is online.`, [{ text: 'OK' }]);
      return;
    }
    if (pricesOutdated(ticket)) {
      Alert.alert('Check the prices again', 'The parts used changed after the price check. Tap Revise prices first, so the client signs the right total.', [{ text: 'OK' }]);
      return;
    }
    // Pre-fill with existing email if available
    setEmailInput(ticket.clientEmail || '');
    setShowEmailModal(true);
  };

  const handleConfirmSendEmail = async () => {
    const email = emailInput.trim();
    if (!email || !email.includes('@')) {
      Alert.alert('Invalid Email', 'Please enter a valid email address.', [{ text: 'OK' }]);
      return;
    }
    setShowEmailModal(false);
    setSendingEmail(true);
    try {
      const pricing = pricingOf(ticket);
      const feeDisplay = pricing ? totalText(pricing) : feeLabel(ticket);

      // With a portal: the portal emails the client from ES Print and keeps the signature (the
      // request id stands in for the old token, so polling resumes when the sheet is reopened).
      const data = PORTAL_URL
        ? await portalFetch('/api/scheduler/sign-requests', {
            method: 'POST',
            body: {
              job_id: ticket.id,
              client_email: email,
              details: {
                machine: ticket.productModel,
                serial_no: ticket.serialNo,
                diagnostic: ticket.diagnosticDone,
                action_done: ticket.serviceFindings,
                recommendation: ticket.recommendation,
                parts_used: pricing
                  ? pricing.lines.map(l => `${l.name} × ${l.qty}: ${peso(l.qty * l.price)}`).join(', ')
                  : allUsed.map(p => (p.qty ? `${p.name} × ${p.qty}` : p.name)).join(', '),
                service_fee: serviceText(ticket),
                ...(pricing && { total: totalText(pricing), price_at: pricing.at }),
                technician: ticket.closedBy,
                service_date: ticket.closedAt
                  ? new Date(ticket.closedAt).toLocaleDateString('en-PH', { year: 'numeric', month: 'long', day: 'numeric' }) : '',
              },
            },
          }).then(d => ({ success: true, token: d.request.id }))
        : await (await fetch(`${ESIGN_BASE_URL}/api/send-sign-request`, {
            method:  'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ticketNo:    ticket.ticketNo,
              clientName:  ticket.clientName,
              clientEmail: email,
              techName:    ticket.closedBy,
              findings:    ticket.serviceFindings || 'See service report.',
              closedAt:    ticket.closedAt,
              feeDisplay,
            }),
          })).json();

      if (data.success) {
        setEmailSent(true);
        setPendingToken(data.token);
        // Save token to ticket so it persists if sheet is closed/reopened
        if (ticket?.id) {
          updateTicket(ticket.id, { esignToken: data.token }, null);
        }
        Alert.alert(
          '📧 Email Sent!',
          `Signing request sent to:\n${email}\n\nThe client will receive a link to sign the service report. This screen checks for their signature for 15 minutes while it is open; after that, tap Check Now.`,
          [{ text: 'OK' }]
        );
      } else {
        throw new Error(data.error || 'Failed to send email.');
      }
    } catch (err) {
      // A portal without the e-sign (portal PR #151, not on staging yet) answers a bare 404; the e-sign's
      // own 404 ("Job not found…") carries an error message and is shown as it is.
      if (err.status === 404 && !err.data?.error) {
        Alert.alert('Not available yet', "Client e-sign by email isn't on this server yet. The ticket is already closed; only the client's signature is missing.", [{ text: 'OK' }]);
      } else {
        Alert.alert('Send Failed', err.message || 'Could not send the signing email. Please check your connection.', [{ text: 'OK' }]);
      }
    } finally {
      setSendingEmail(false);
    }
  };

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

  const backupParts = backupPartsOf(ticket);
  const reqParts    = (ticket.partsRequests || []).flatMap(r => r.parts || []);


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

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll} style={{ flex: 1 }}>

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
                <Text style={[styles.findingsLabel, { color: textMuted }]}>Action</Text>
                <Text style={[styles.findingsText, { color: textMain }]}>{ticket.serviceFindings || 'No action recorded.'}</Text>
                {!!ticket.recommendation && (
                  <>
                    <Text style={[styles.findingsLabel, { color: amber, marginTop: 10 }]}>Recommendation</Text>
                    <Text style={[styles.findingsText, { color: textMain }]}>{ticket.recommendation}</Text>
                  </>
                )}
              </SectionCard>

              {/* Parts used on-site */}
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

              <Sr2Card ticket={ticket.signatureUri || !signedByClient ? ticket : { ...ticket, signatureUri: sigUri }} />

              {/* Fee: in the prices once they are checked */}
              {hasFee(ticket) && !pricingOf(ticket) && (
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
              )}

              {(!!ticket.arrivalNote || !!ticket.arrivalSignature) && (
                <SectionCard title="On Arrival" icon="location-outline" iconColor={blue} cardBg={cardBg} border={border} textMain={textMain}>
                  {!!ticket.arrivalNote && <Text style={[styles.arrivalCaption, { color: textMuted, marginTop: 0, fontWeight: '600' }]}>SR 2</Text>}
                  {!!ticket.arrivalNote && <Text style={[styles.arrivalNote, { color: textMain }]}>{ticket.arrivalNote}</Text>}
                  {!!ticket.arrivalSignature && (
                    <View style={[styles.arrivalSig, { borderColor: border }]}>
                      <SignatureImage uri={ticket.arrivalSignature} style={{ width: '100%', height: 110 }} />
                    </View>
                  )}
                  {!!ticket.arrivalSignature && <Text style={[styles.arrivalCaption, { color: textMuted }]}>× Client acknowledged the technician's arrival</Text>}
                </SectionCard>
              )}

              {/* Technician */}
              <SectionCard title="Service Personnel" icon="person-outline" iconColor={blue} cardBg={cardBg} border={border} textMain={textMain}>
                <InfoLine label="Technician" value={ticket.closedBy || '—'} textMain={textMain} textMuted={textMuted} />
                <InfoLine label="Arrival"    value={ticket.arrivalLocation || '—'} textMain={textMain} textMuted={textMuted} />
                <InfoLine label="Closed"     value={ticket.closedLocation || '—'}  textMain={textMain} textMuted={textMuted} last />
              </SectionCard>

              {/* Client Signature info — captured via email signing flow */}
              <View style={[styles.sigInfoCard, {
                backgroundColor: cardBg,
                borderColor: signedByClient ? 'rgba(16,185,129,0.45)' : emailSent ? 'rgba(245,158,11,0.45)' : border,
              }]}>
                <Ionicons
                  name={signedByClient ? 'checkmark-circle' : emailSent ? 'time-outline' : 'mail-outline'}
                  size={15}
                  color={signedByClient ? green : emailSent ? amber : blue}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.sigInfoText, { color: textMuted }]}>
                    {signedByClient
                      ? `✅ ${ticket.clientName} has signed the service report.`
                      : emailSent
                      ? 'Waiting for client signature... Checking every 30s for 15 minutes, then tap Check Now.'
                      : 'Send a signing link to the client via email.'
                    }
                  </Text>
                  {emailSent && !signedByClient && (
                    <TouchableOpacity onPress={handleCheckNow} style={styles.checkNowBtn} activeOpacity={0.7}>
                      <Ionicons name="refresh-outline" size={13} color={amber} />
                      <Text style={[styles.checkNowText, { color: amber }]}>Check Now</Text>
                    </TouchableOpacity>
                  )}
                </View>
              </View>

              {/* Show signature image if client has signed */}
              {signedByClient && sigUri && (
                <View style={[styles.sigCard, { backgroundColor: cardBg, borderColor: 'rgba(16,185,129,0.45)' }]}>
                  <Text style={[styles.sigCardLabel, { color: green }]}>CLIENT SIGNATURE</Text>
                  <View style={[styles.sigWrap, { borderColor: 'rgba(16,185,129,0.25)', backgroundColor: '#fff', minHeight: 120 }]}>
                    {Platform.OS === 'web' ? (
                      // eslint-disable-next-line react-native/no-inline-styles
                      <img
                        src={sigUri}
                        alt="Client Signature"
                        style={{ width: '100%', height: 120, objectFit: 'contain', display: 'block' }}
                      />
                    ) : (
                      <Image
                        source={{ uri: sigUri }}
                        style={styles.sigImage}
                        resizeMode="contain"
                      />
                    )}
                  </View>
                  <Text style={[styles.sigCaption, { color: textMuted }]}>× Client acknowledged service completion</Text>
                </View>
              )}

              <View style={{ height: 16 }} />
            </ScrollView>

            <View style={[styles.footer, { borderTopColor: border }]}>
              <TouchableOpacity style={[styles.doneBtn, { borderColor: border }]} onPress={onClose} activeOpacity={0.8}>
                <Ionicons name="checkmark" size={18} color={green} />
                <Text style={[styles.doneBtnText, { color: green }]}>Done</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.emailBtn,
                  signedByClient && { backgroundColor: green },
                  sendingEmail && { opacity: 0.7 },
                ]}
                onPress={signedByClient ? () => setShowPrintPreview(true) : handleSendEmail}
                disabled={sendingEmail}
                activeOpacity={0.85}
              >
                {sendingEmail
                  ? <ActivityIndicator size="small" color="#fff" />
                  : <Ionicons name={signedByClient ? 'document-text-outline' : emailSent ? 'refresh-outline' : 'mail-outline'} size={18} color="#fff" />
                }
                <Text style={styles.emailBtnText}>
                  {sendingEmail ? 'Sending…' : signedByClient ? 'View Signed Report' : emailSent ? 'Resend Email' : 'Send Email'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Print Preview / Email Modal — always white document view */}
      <PrintPreviewModal
        visible={showPrintPreview}
        ticket={ticket}
        sigUri={sigUri}
        onClose={() => setShowPrintPreview(false)}
      />

      {/* ── Email Input Modal ── */}
      <Modal visible={showEmailModal} transparent animationType="fade" onRequestClose={() => setShowEmailModal(false)}>
        <View style={styles.emailOverlay}>
          <View style={[styles.emailModal, { backgroundColor: isDark ? '#1A2640' : '#FFFFFF' }]}>
            <Text style={[styles.emailModalTitle, { color: isDark ? '#F8FAFC' : '#0F172A' }]}>
              📧 Send Signing Request
            </Text>
            <Text style={[styles.emailModalSub, { color: isDark ? '#94A3B8' : '#64748B' }]}>
              Enter the client's email address. They will receive a link to sign the service report.
            </Text>
            <View style={[styles.emailInputWrap, { backgroundColor: isDark ? '#0F172A' : '#F1F5F9', borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)' }]}>
              <Ionicons name="mail-outline" size={18} color={isDark ? '#94A3B8' : '#64748B'} />
              <TextInput
                value={emailInput}
                onChangeText={setEmailInput}
                placeholder="client@example.com"
                placeholderTextColor={isDark ? '#475569' : '#94A3B8'}
                style={[styles.emailInputField, { color: isDark ? '#F8FAFC' : '#0F172A' }]}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoFocus
              />
            </View>
            <View style={styles.emailModalBtns}>
              <TouchableOpacity
                style={[styles.emailModalCancel, { borderColor: isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)' }]}
                onPress={() => setShowEmailModal(false)}
                activeOpacity={0.7}
              >
                <Text style={[styles.emailModalCancelText, { color: isDark ? '#94A3B8' : '#64748B' }]}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.emailModalSend}
                onPress={handleConfirmSendEmail}
                activeOpacity={0.85}
              >
                <Ionicons name="send" size={16} color="#fff" />
                <Text style={styles.emailModalSendText}>Send Email</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
    <View style={[sStyles.infoLine, !last && { borderBottomWidth: 1, borderBottomColor: 'rgba(0,0,0,0.06)' }]}>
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
  scroll:        { paddingHorizontal: 20, paddingBottom: 8 },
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
  arrivalNote:    { fontSize: 14, lineHeight: 20 },
  arrivalSig:     { borderWidth: 1, borderRadius: 10, overflow: 'hidden', backgroundColor: '#fff', marginTop: 10 },
  arrivalCaption: { fontSize: 11, marginTop: 6 },
  feeAmount: { fontSize: 30, fontWeight: '800' },
  footer:        { flexDirection: 'row', gap: 10, paddingHorizontal: 20, paddingVertical: 14, borderTopWidth: 1 },
  doneBtn:       { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12, borderWidth: 1.5, paddingVertical: 14 },
  doneBtnText:   { fontSize: 13, fontWeight: '700' },
  emailBtn:      { flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#10B981', borderRadius: 12, paddingVertical: 14 },
  emailBtnText:  { color: '#fff', fontSize: 14, fontWeight: '800' },
  // Signature info hint
  sigInfoCard:   { flexDirection: 'row', alignItems: 'flex-start', gap: 10, borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 },
  sigInfoText:   { fontSize: 12, flex: 1, lineHeight: 18 },
  checkNowBtn:   { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  checkNowText:  { fontSize: 12, fontWeight: '700' },
  sigCard:       { borderWidth: 1.5, borderRadius: 14, padding: 14, marginBottom: 12 },
  sigCardLabel:  { fontSize: 10, fontWeight: '800', letterSpacing: 0.7, marginBottom: 8 },
  sigWrap:       { borderWidth: 1, borderRadius: 10, overflow: 'hidden', marginBottom: 6 },
  sigImage:      { width: '100%', height: 120 },
  sigCaption:    { fontSize: 11 },
  // Email modal
  emailOverlay:      { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  emailModal:        { width: '100%', borderRadius: 20, padding: 24, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 20, elevation: 10 },
  emailModalTitle:   { fontSize: 17, fontWeight: '800', marginBottom: 6 },
  emailModalSub:     { fontSize: 13, lineHeight: 19, marginBottom: 18 },
  emailInputWrap:    { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 4, marginBottom: 20 },
  emailInputField:   { flex: 1, fontSize: 15, paddingVertical: 12 },
  emailModalBtns:    { flexDirection: 'row', gap: 10 },
  emailModalCancel:  { flex: 1, borderWidth: 1.5, borderRadius: 12, paddingVertical: 14, alignItems: 'center', justifyContent: 'center' },
  emailModalCancelText: { fontSize: 14, fontWeight: '700' },
  emailModalSend:    { flex: 2, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: '#10B981', borderRadius: 12, paddingVertical: 14 },
  emailModalSendText:{ fontSize: 14, fontWeight: '800', color: '#fff' },
});
