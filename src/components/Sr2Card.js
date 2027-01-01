/**
 * Sr2Card — SR 2 (Service Report 2; owner, 2026-12-26) on the FSE's ticket and in the service summary: the final prices
 * with their VAT, and the pictures (the SR 2 form and reference reports). The web Schedule shows the same on the ticket.
 */
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Modal, ActivityIndicator, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useTickets } from '../context/TicketContext';
import PriceCheckSheet from './PriceCheckSheet';
import { photoUri } from '../utils/portal';
import { pickPhoto, shrinkPhoto } from '../utils/photo';
import { PHOTO_LABEL, peso, photosOf, priceLabel, priceRows, pricesOutdated, pricingOf } from '../utils/pricing';

export default function Sr2Card({ ticket }) {
  const { colors } = useTheme();
  const [checking, setChecking] = useState(false);
  const [shown, setShown] = useState(null); // the picture on screen: { uri, kind, id }; no id = picked, not added yet
  const pricing = pricingOf(ticket);
  const photos = photosOf(ticket);
  const signed = !!(ticket.signedAt || ticket.signatureUri);

  const pick = async (kind) => {
    try {
      const uri = await pickPhoto();
      if (uri) setShown({ uri, kind });
    } catch (e) {
      Alert.alert('Could not open the pictures', e.message);
    }
  };
  const row = (label, value, bold) => (
    <View key={label} style={styles.row}>
      <Text style={[styles.rowText, { color: colors.text, flex: 1 }, bold && styles.bold]}>{label}</Text>
      <Text style={[styles.rowText, { color: colors.text }, bold && styles.bold]}>{value}</Text>
    </View>
  );
  const button = (icon, label, onPress, color) => (
    <TouchableOpacity key={label} style={[styles.btn, { borderColor: color, backgroundColor: `${color}18` }]} onPress={onPress} activeOpacity={0.8} accessibilityRole="button">
      <Ionicons name={icon} size={16} color={color} />
      <Text style={[styles.btnText, { color }]}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.head}>
        <Ionicons name="receipt-outline" size={17} color={colors.success} />
        <Text style={[styles.title, { color: colors.text }]}>SR 2: prices and pictures</Text>
      </View>

      {pricing ? (
        <>
          {pricing.lines.map(l => row(`${l.name} × ${l.qty}`, peso(l.qty * l.price)))}
          {row('Service', peso(pricing.service))}
          <View style={[styles.line, { borderColor: colors.border }]} />
          {priceRows(pricing).map(([k, v], i) => row(k, v, i === 2))}
          <Text style={[styles.small, { color: colors.textMuted }]}>{priceLabel(pricing)} · checked by {pricing.by}</Text>
          {pricesOutdated(ticket) && !signed && (
            <Text style={[styles.small, { color: colors.warning, fontWeight: '700' }]}>The parts used changed after this check. Please check the prices again.</Text>
          )}
        </>
      ) : <Text style={[styles.small, { color: colors.textMuted }]}>The final prices are not checked yet.</Text>}
      {signed
        ? <Text style={[styles.small, { color: colors.textMuted }]}>The client signed this report, so the prices can no longer change.</Text>
        : <View style={styles.btns}>{button('pricetag-outline', pricing ? 'Revise prices' : 'Check prices', () => setChecking(true), colors.success)}</View>}

      <View style={[styles.line, { borderColor: colors.border }]} />
      {photos.length > 0 && (
        <View style={styles.photos}>
          {photos.map(p => (
            <TouchableOpacity key={p.id} onPress={() => setShown({ ...p, uri: photoUri(ticket.id, p) })} activeOpacity={0.8} accessibilityRole="imagebutton" accessibilityLabel={`${PHOTO_LABEL[p.kind]} picture`}>
              <Image source={{ uri: photoUri(ticket.id, p) }} style={[styles.thumb, { borderColor: colors.border }]} />
              <Text style={[styles.thumbText, { color: colors.textMuted }]}>{PHOTO_LABEL[p.kind]}</Text>
            </TouchableOpacity>
          ))}
        </View>
      )}
      <View style={styles.btns}>
        {button('image-outline', 'Add SR 2 picture', () => pick('sr2'), colors.info)}
        {button('attach-outline', 'Add reference', () => pick('reference'), colors.info)}
      </View>

      {checking && <PriceCheckSheet ticket={ticket} onClose={() => setChecking(false)} />}
      {shown && <PhotoViewer ticketId={ticket.id} photo={shown} onClose={() => setShown(null)} />}
    </View>
  );
}

/** A picture on the whole screen: one just picked (Add), or one already on the report (Remove). */
function PhotoViewer({ ticketId, photo, onClose }) {
  const { addReportPhoto, removeReportPhoto } = useTickets();
  const preview = useRef(null);
  const open = useRef(true);
  useEffect(() => () => { open.current = false; }, []);
  const [ratio, setRatio] = useState(0); // width / height once the picture is in; 0 = not yet
  const [body, setBody] = useState({ width: 0, height: 0 });
  const width = Math.min(body.width, body.height * (ratio || 1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sure, setSure] = useState(false);

  const run = async (work) => {
    setBusy(true);
    setError('');
    try {
      await work();
      if (open.current) onClose(); // else closed meanwhile (weak signal), and another picture may be on screen
    } catch (e) {
      setError(e.message || 'Something went wrong. Please try again.');
      setBusy(false);
    }
  };
  const add = () => run(async () => addReportPhoto(ticketId, photo.kind, await shrinkPhoto(preview, photo.uri)));
  const remove = () => (sure ? run(() => removeReportPhoto(ticketId, photo.id)) : setSure(true));
  const action = photo.id ? remove : add;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.viewer}>
        <Text style={styles.viewerTitle}>{PHOTO_LABEL[photo.kind]}{photo.by ? ` · ${photo.by}` : ''}</Text>
        <View style={styles.viewerBody} onLayout={e => setBody(e.nativeEvent.layout)}>
          {/* Just around the picture: on phones this view is what gets saved (utils/photo.js). */}
          <View ref={preview} collapsable={false} style={{ backgroundColor: '#fff', width, height: width / (ratio || 1) }}>
            <Image
              source={{ uri: photo.uri }}
              style={{ width: '100%', height: '100%' }}
              resizeMode="contain"
              onLoad={({ nativeEvent: { source } }) => {
                const fit = (w, h) => setRatio(w && h ? w / h : 1);
                if (source) fit(source.width, source.height);
                else Image.getSize(photo.uri, fit, () => fit()); // the web's event has no size
              }}
              onError={() => setError('This picture could not be opened.')}
            />
          </View>
        </View>
        {!!error && <Text style={styles.viewerError} accessibilityRole="alert">{error}</Text>}
        <View style={styles.viewerBtns}>
          <TouchableOpacity style={[styles.viewerBtn, { backgroundColor: 'rgba(255,255,255,0.15)' }]} onPress={onClose} accessibilityRole="button">
            <Text style={styles.viewerBtnText}>{photo.id ? 'Close' : 'Cancel'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.viewerBtn, { backgroundColor: photo.id ? '#DC2626' : '#10B981' }, (busy || (!photo.id && !ratio)) && { opacity: 0.5 }]}
            onPress={action} disabled={busy || (!photo.id && !ratio)} accessibilityRole="button"
          >
            {busy ? <ActivityIndicator size="small" color="#fff" /> : <Text style={styles.viewerBtnText}>{!photo.id ? 'Add to report' : sure ? 'Tap again to remove' : 'Remove'}</Text>}
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 14, padding: 14, marginBottom: 12, borderWidth: 1 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  title: { fontSize: 14, fontWeight: '700' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 4 },
  rowText: { fontSize: 13 },
  bold: { fontSize: 16, fontWeight: '800' },
  small: { fontSize: 12, lineHeight: 17, marginTop: 2 },
  line: { borderTopWidth: 1, marginVertical: 8 },
  btns: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  btn: { flexGrow: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 12 },
  btnText: { fontSize: 13, fontWeight: '700' },
  photos: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 4 },
  thumb: { width: 76, height: 76, borderRadius: 10, borderWidth: 1 },
  thumbText: { fontSize: 11, marginTop: 3, textAlign: 'center' },
  viewer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', paddingHorizontal: 16, paddingTop: 48, paddingBottom: 28 },
  viewerTitle: { color: '#fff', fontSize: 14, fontWeight: '700', textAlign: 'center' },
  viewerBody: { flex: 1, alignItems: 'center', justifyContent: 'center', marginVertical: 14 },
  viewerError: { color: '#FCA5A5', fontSize: 13, fontWeight: '600', textAlign: 'center', marginBottom: 10 },
  viewerBtns: { flexDirection: 'row', gap: 12 },
  viewerBtn: { flex: 1, minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  viewerBtnText: { color: '#fff', fontSize: 14, fontWeight: '800' },
});
