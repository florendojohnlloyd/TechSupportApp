/**
 * PriceCheckSheet — SR 2's final price check (owner, 2026-12-26): the price of each part used and of the service, standard
 * or special price for this client, and the VAT, counted while typing. Opened from Sr2Card; saved as the report's `pricing`.
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, TextInput, TouchableOpacity, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useTickets } from '../context/TicketContext';
import BlurBottomSheet from './BlurBottomSheet';
import { amountOf } from './BudgetRequestSheet';
import { peso, priceRows, pricingOf, usedPartsOf } from '../utils/pricing';

const PRICES = [{ key: 'standard', label: 'Standard price' }, { key: 'special', label: 'Special price' }];
const VATS = [{ key: 'in', label: 'VAT in', hint: 'The prices already include the 12% VAT.' }, { key: 'ex', label: 'VAT ex', hint: 'The 12% VAT is added on top of the prices.' }];

export default function PriceCheckSheet({ ticket, onClose }) {
  const { colors } = useTheme();
  const { user } = useAuth();
  const { updateTicket } = useTickets();
  const last = pricingOf(ticket);
  const parts = usedPartsOf(ticket);

  const [clientPrice, setClientPrice] = useState(last?.clientPrice || 'standard');
  const [vat, setVat] = useState(last?.vat || 'in');
  const [prices, setPrices] = useState(() => Object.fromEntries((last?.lines || []).map(l => [l.name, String(l.price)])));
  const [service, setService] = useState(String(last?.service ?? (parseFloat(ticket.serviceFee) || 0)));
  const [error, setError] = useState('');

  const free = ticket.feeType === 'warranty' ? ' (Warranty)' : ticket.feeType === 'no_fee' ? ' (No fee)' : '';
  const lines = parts.map(p => ({ ...p, price: amountOf(prices[p.name] || '') }));
  const pricing = { clientPrice, vat, lines, service: amountOf(service) };
  const bad = lines.find(l => isNaN(l.price))?.name || (isNaN(pricing.service) ? 'the service' : '');

  const save = () => {
    if (bad) { setError(`Enter the price of ${bad}. Put 0 if it is free.`); return; }
    // Always later than the check it revises and the arrival, also when those came from a phone whose clock is ahead: the
    // latest check wins, and one from before the arrival does not count (pricingOf).
    const after = (iso) => (Date.parse(iso) || 0) + 1;
    const at = new Date(Math.max(Date.now(), after(ticket.pricing?.at), after(ticket.arrivalAt))).toISOString();
    updateTicket(ticket.id, {
      pricing: { ...pricing, at, by: user.name },
      // The client was sent the old prices: that link ends (the portal does it) and the report is sent again.
      ...(ticket.esignToken && { esignToken: null }),
    }, null);
    onClose();
  };

  const choice = (options, value, set) => (
    <View style={styles.choices} accessibilityRole="radiogroup">
      {options.map(o => {
        const on = o.key === value;
        return (
          <TouchableOpacity
            key={o.key}
            style={[styles.choice, { borderColor: on ? colors.success : colors.border, backgroundColor: on ? colors.successBg : colors.surface }]}
            onPress={() => set(o.key)}
            activeOpacity={0.8}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.label}
          >
            <Text style={[styles.choiceText, { color: on ? colors.success : colors.text }]}>{o.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
  const price = (label, sub, value, onChangeText, amount) => (
    <View key={label} style={[styles.line, { borderBottomColor: colors.border }]}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[styles.lineName, { color: colors.text }]}>{label}</Text>
        {!!sub && <Text style={[styles.small, { color: colors.textMuted }]}>{sub}{isNaN(amount) ? '' : ` = ${peso(amount)}`}</Text>}
      </View>
      <View style={[styles.amountBox, { borderColor: colors.border, backgroundColor: colors.surface }]}>
        <Text style={[styles.peso, { color: colors.success }]}>₱</Text>
        <TextInput
          value={value}
          onChangeText={v => { onChangeText(v); setError(''); }}
          placeholder="0.00"
          placeholderTextColor={colors.textLight}
          keyboardType="decimal-pad"
          selectTextOnFocus
          style={[styles.amount, { color: colors.text }]}
          accessibilityLabel={`Price of ${label}`}
        />
      </View>
    </View>
  );

  return (
    <BlurBottomSheet visible onClose={onClose}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: colors.text }]}>Final price check</Text>
        <Text style={[styles.subtitle, { color: colors.textMuted }]}>Check the price of the parts and the service before the client signs</Text>

        {choice(PRICES, clientPrice, setClientPrice)}
        {lines.map(l => price(l.name, `Qty ${l.qty}`, prices[l.name] || '', v => setPrices(prev => ({ ...prev, [l.name]: v })), l.qty * l.price))}
        {!lines.length && <Text style={[styles.small, { color: colors.textMuted, marginBottom: 6 }]}>No parts are ticked as used on this ticket.</Text>}
        {price(`Service${free}`, '', service, setService, 0)}

        <View style={{ height: 14 }} />
        {choice(VATS, vat, setVat)}
        <Text style={[styles.small, { color: colors.textMuted }]}>{VATS.find(v => v.key === vat).hint}</Text>

        <View style={[styles.totals, { backgroundColor: colors.successBg }]}>
          {priceRows({ ...pricing, lines: lines.map(l => ({ ...l, price: l.price || 0 })), service: pricing.service || 0 }).map(([k, v], i) => (
            <View key={k} style={styles.totalRow}>
              <Text style={[styles.totalText, { color: colors.text }, i === 2 && styles.total]}>{k}</Text>
              <Text style={[styles.totalText, { color: colors.text }, i === 2 && styles.total]}>{v}</Text>
            </View>
          ))}
        </View>
        {!!error && <Text style={[styles.error, { color: colors.danger }]} accessibilityRole="alert">{error}</Text>}

        <View style={styles.btnRow}>
          <TouchableOpacity style={[styles.cancelBtn, { borderColor: colors.border }]} onPress={onClose} activeOpacity={0.75}>
            <Text style={[styles.cancelText, { color: colors.textMuted }]}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity style={[styles.saveBtn, { backgroundColor: colors.success }]} onPress={save} activeOpacity={0.85}>
            <Ionicons name="checkmark" size={16} color="#fff" />
            <Text style={styles.saveText}>Save prices</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </BlurBottomSheet>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 28 },
  title: { fontSize: 22, fontWeight: '800' },
  subtitle: { fontSize: 13, marginTop: 3, marginBottom: 16 },
  choices: { flexDirection: 'row', gap: 8, marginBottom: 8 },
  choice: { flex: 1, minHeight: 44, borderWidth: 1.5, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  choiceText: { fontSize: 13, fontWeight: '700' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderBottomWidth: 1 },
  lineName: { fontSize: 13.5, fontWeight: '700' },
  small: { fontSize: 12, marginTop: 2 },
  amountBox: { flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderRadius: 12, paddingHorizontal: 10, width: 140 },
  peso: { fontSize: 15, fontWeight: '800', marginRight: 6 },
  amount: { flex: 1, minWidth: 0, fontSize: 15, fontWeight: '700', paddingVertical: 10, textAlign: 'right' },
  totals: { borderRadius: 14, padding: 14, marginTop: 14 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  totalText: { fontSize: 13.5, fontWeight: '600' },
  total: { fontSize: 18, fontWeight: '800' },
  error: { fontSize: 12.5, fontWeight: '600', marginTop: 10 },
  btnRow: { flexDirection: 'row', gap: 12, marginTop: 18 },
  cancelBtn: { paddingVertical: 14, paddingHorizontal: 20, borderRadius: 12, borderWidth: 1, alignItems: 'center' },
  cancelText: { fontSize: 14, fontWeight: '600' },
  saveBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: 12, paddingVertical: 14 },
  saveText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
