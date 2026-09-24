/**
 * SignaturePad — finger-draw signature capture.
 * Uses PanResponder to track touch paths, renders via react-native-svg.
 * Captures final image via react-native-view-shot (base64 PNG).
 */
import React, { useRef, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, PanResponder,
  Modal, ActivityIndicator,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import ViewShot from 'react-native-view-shot';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

export default function SignaturePad({ visible, onConfirm, onCancel }) {
  const { colors, isDark } = useTheme();

  const [paths, setPaths]     = useState([]);   // completed SVG path strings
  const [current, setCurrent] = useState('');   // active path string
  const [capturing, setCapturing] = useState(false);
  const viewShotRef = useRef(null);
  const activeRef   = useRef('');

  // Always use a white background and dark stroke so the captured PNG
  // is readable when embedded in the HTML print (white page).
  const bgColor    = '#FFFFFF';
  const strokeColor = '#0F172A';
  const borderColor = isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.12)';
  const textMain   = isDark ? '#F8FAFC' : '#0F172A';
  const textMuted  = isDark ? '#94A3B8' : '#64748B';

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,

      onPanResponderGrant: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        const start = `M${locationX.toFixed(1)},${locationY.toFixed(1)}`;
        activeRef.current = start;
        setCurrent(start);
      },

      onPanResponderMove: (evt) => {
        const { locationX, locationY } = evt.nativeEvent;
        const next = `${activeRef.current} L${locationX.toFixed(1)},${locationY.toFixed(1)}`;
        activeRef.current = next;
        setCurrent(next);
      },

      onPanResponderRelease: () => {
        if (activeRef.current) {
          setPaths(prev => [...prev, activeRef.current]);
          activeRef.current = '';
          setCurrent('');
        }
      },
    })
  ).current;

  const clearSignature = () => {
    setPaths([]);
    setCurrent('');
    activeRef.current = '';
  };

  const confirmSignature = useCallback(async () => {
    if (paths.length === 0) return;
    setCapturing(true);
    try {
      const uri = await viewShotRef.current.capture();
      // uri is a base64 PNG data URI
      onConfirm(uri);
    } catch (e) {
      console.warn('SignaturePad capture error:', e);
      onConfirm(null);
    } finally {
      setCapturing(false);
    }
  }, [paths, onConfirm]);

  const hasStrokes = paths.length > 0 || current.length > 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onCancel}
    >
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: isDark ? '#141F33' : '#FFFFFF' }]}>

          {/* Header */}
          <View style={styles.handle} />
          <View style={styles.header}>
            <View>
              <Text style={[styles.title, { color: textMain }]}>Client Signature</Text>
              <Text style={[styles.subtitle, { color: textMuted }]}>Draw signature in the box below</Text>
            </View>
            <TouchableOpacity
              onPress={onCancel}
              style={[styles.closeBtn, { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' }]}
            >
              <Ionicons name="close" size={18} color={textMuted} />
            </TouchableOpacity>
          </View>

          {/* Canvas */}
          <ViewShot
            ref={viewShotRef}
            options={{ format: 'png', quality: 1.0, result: 'data-uri' }}
            style={[styles.canvasWrap, { borderColor, backgroundColor: bgColor }]}
          >
            <View style={styles.canvas} {...panResponder.panHandlers}>
              <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
                {paths.map((d, i) => (
                  <Path
                    key={i}
                    d={d}
                    stroke={strokeColor}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                ))}
                {current.length > 0 && (
                  <Path
                    d={current}
                    stroke={strokeColor}
                    strokeWidth={2.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    fill="none"
                  />
                )}
              </Svg>

              {!hasStrokes && (
                <View style={styles.placeholder} pointerEvents="none">
                  <Ionicons name="create-outline" size={28} color={isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.1)'} />
                  <Text style={[styles.placeholderText, { color: isDark ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.15)' }]}>
                    Sign here
                  </Text>
                </View>
              )}
            </View>
          </ViewShot>

          {/* Signature line */}
          <View style={[styles.signLine, { borderColor: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)' }]}>
            <Text style={[styles.signLineLabel, { color: textMuted }]}>× Signature above</Text>
          </View>

          {/* Actions */}
          <View style={styles.actions}>
            <TouchableOpacity
              style={[styles.clearBtn, { borderColor, backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)' }]}
              onPress={clearSignature}
              activeOpacity={0.7}
            >
              <Ionicons name="refresh" size={16} color={textMuted} />
              <Text style={[styles.clearBtnText, { color: textMuted }]}>Clear</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.confirmBtn, !hasStrokes && { opacity: 0.45 }]}
              onPress={confirmSignature}
              disabled={!hasStrokes || capturing}
              activeOpacity={0.82}
            >
              {capturing
                ? <ActivityIndicator size="small" color="#fff" />
                : <Ionicons name="checkmark" size={18} color="#fff" />
              }
              <Text style={styles.confirmBtnText}>Confirm Signature</Text>
            </TouchableOpacity>
          </View>

          <View style={{ height: 24 }} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  handle: {
    width: 40, height: 4, borderRadius: 2,
    backgroundColor: 'rgba(150,150,150,0.4)',
    alignSelf: 'center', marginBottom: 16,
  },
  header: {
    flexDirection: 'row', alignItems: 'flex-start',
    justifyContent: 'space-between', marginBottom: 16,
  },
  title: { fontSize: 20, fontWeight: '800' },
  subtitle: { fontSize: 13, marginTop: 3 },
  closeBtn: {
    width: 34, height: 34, borderRadius: 17,
    justifyContent: 'center', alignItems: 'center',
  },
  canvasWrap: {
    borderWidth: 1.5, borderRadius: 14,
    height: 220,
  },
  canvas: { flex: 1 },
  placeholder: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center', alignItems: 'center', gap: 6,
  },
  placeholderText: { fontSize: 14, fontWeight: '500' },
  signLine: {
    borderTopWidth: 1, marginTop: 8, paddingTop: 6,
    alignItems: 'flex-start',
  },
  signLineLabel: { fontSize: 11, fontWeight: '500', marginLeft: 4 },
  actions: {
    flexDirection: 'row', gap: 12, marginTop: 16,
  },
  clearBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    borderWidth: 1, borderRadius: 12,
    paddingVertical: 13, paddingHorizontal: 18,
  },
  clearBtnText: { fontSize: 14, fontWeight: '600' },
  confirmBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'center', gap: 8,
    backgroundColor: '#10B981', borderRadius: 12, paddingVertical: 14,
  },
  confirmBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
