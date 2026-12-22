/**
 * SignaturePad — an inline finger/mouse-draw box (used under the arrival note, ArrivalSheet).
 * Strokes live in refs (a PanResponder's handlers would see stale state) and render through a tick.
 * onChange gets a data:image/svg+xml;base64 URI after each stroke, or null after Clear.
 */
import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, PanResponder } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';

/** The strokes as an SVG data URI (white background), the form <Image>, <img> and print pages all read. */
export function buildSvgUri(paths, w, h) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">`
    + `<rect width="${w}" height="${h}" fill="white"/>`
    + paths.map(d => `<path d="${d}" stroke="#0F172A" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`).join('')
    + '</svg>';
  const b64 = typeof btoa === 'function' ? btoa(svg) : Buffer.from(svg).toString('base64'); // the SVG is ASCII only
  return `data:image/svg+xml;base64,${b64}`;
}

export default function SignaturePad({ onChange, borderColor, mutedColor, label = 'Client signature' }) {
  const [, setTick] = useState(0);
  const paths = useRef([]);
  const current = useRef('');
  const last = useRef(null);
  const size = useRef({ w: 320, h: 150 });
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const point = (evt) => [Math.round(evt.nativeEvent.locationX), Math.round(evt.nativeEvent.locationY)];
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false, // a sheet or scroll view must not take the stroke midway
    onPanResponderGrant: (evt) => {
      const [x, y] = point(evt);
      last.current = [x, y];
      current.current = `M${x},${y} L${x},${y}`; // a tap leaves a dot
      setTick(t => t + 1);
    },
    onPanResponderMove: (evt) => {
      const [x, y] = point(evt);
      const [lx, ly] = last.current || [x, y];
      if (Math.abs(x - lx) + Math.abs(y - ly) < 2) return; // whole pixels, every 2 px: keeps the saved report small
      last.current = [x, y];
      current.current += ` L${x},${y}`;
      setTick(t => t + 1);
    },
    onPanResponderRelease: () => {
      if (!current.current) return;
      paths.current = [...paths.current, current.current];
      current.current = '';
      setTick(t => t + 1);
      onChangeRef.current?.(buildSvgUri(paths.current, size.current.w, size.current.h));
    },
  })).current;

  const clear = () => {
    paths.current = [];
    current.current = '';
    setTick(t => t + 1);
    onChange?.(null);
  };

  const empty = !paths.current.length && !current.current;
  return (
    <View>
      <View
        style={[styles.canvas, { borderColor }]}
        onLayout={e => { size.current = { w: Math.round(e.nativeEvent.layout.width), h: Math.round(e.nativeEvent.layout.height) }; }}
        {...pan.panHandlers}
      >
        <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none">
          {[...paths.current, current.current].filter(Boolean).map((d, i) => (
            <Path key={i} d={d} stroke="#0F172A" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          ))}
        </Svg>
        {empty && (
          <View style={styles.hint} pointerEvents="none">
            <Ionicons name="create-outline" size={22} color="rgba(0,0,0,0.18)" />
            <Text style={styles.hintText}>Sign here</Text>
          </View>
        )}
      </View>
      <View style={styles.footer}>
        <Text style={[styles.label, { color: mutedColor }]}>× {label}</Text>
        <TouchableOpacity onPress={clear} disabled={empty} style={[styles.clear, empty && { opacity: 0.4 }]} accessibilityRole="button" accessibilityLabel="Clear signature">
          <Ionicons name="refresh" size={14} color={mutedColor} />
          <Text style={[styles.clearText, { color: mutedColor }]}>Clear</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // White in dark mode too: the saved signature is dark ink on white.
  canvas: { height: 150, borderWidth: 1, borderStyle: 'dashed', borderRadius: 12, backgroundColor: '#FFFFFF', overflow: 'hidden', userSelect: 'none', touchAction: 'none' },
  hint: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', gap: 4 },
  hintText: { fontSize: 13, fontWeight: '500', color: 'rgba(0,0,0,0.22)' },
  footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  label: { fontSize: 11, fontWeight: '600' },
  clear: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 6 },
  clearText: { fontSize: 12, fontWeight: '600' },
});
