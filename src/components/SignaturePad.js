/**
 * SignaturePad — finger-draw signature capture.
 *
 * Fix history:
 *  v3 — Removed ViewShot (SVG native layer not captured on Android).
 *       Removed btoa SVG export (fails on Android with Unicode).
 *       Now stores all paths in a ref (avoids stale-closure in PanResponder)
 *       and syncs to state only for re-render.
 *       On confirm, builds a minimal HTML page and uses expo-print's
 *       printToFileAsync to produce a PNG-equivalent via PDF, OR simply
 *       serialises the SVG as a data URI using only ASCII-safe characters.
 *
 *  The exported URI is:  data:image/svg+xml,...   (URL-encoded, not base64)
 *  This works in:
 *    - React Native <Image source={{ uri }} />
 *    - HTML <img src="...">  (for expo-print PDF)
 */
import React, { useRef, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, PanResponder,
  Modal, ActivityIndicator,
} from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../context/ThemeContext';

/** Build a Base64-encoded SVG data URI from path strings (safe for React Native Web & HTML img/CSS). */
function buildSvgUri(pathStrings, w, h) {
  const pathEls = pathStrings
    .map(
      d =>
        `<path d="${d}" stroke="#0F172A" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`,
    )
    .join('');

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">` +
    `<rect width="${w}" height="${h}" fill="white"/>` +
    pathEls +
    `</svg>`;

  try {
    let b64;
    if (typeof btoa === 'function') {
      b64 = btoa(unescape(encodeURIComponent(svg)));
    } else if (typeof Buffer !== 'undefined') {
      b64 = Buffer.from(svg).toString('base64');
    }
    if (b64) {
      return 'data:image/svg+xml;base64,' + b64;
    }
  } catch (e) {
    console.warn('SignaturePad base64 encoding failed:', e);
  }

  // Fallback: replace '#' with '%23' so CSS url() does not break
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg).replace(/#/g, '%23');
}

export default function SignaturePad({ visible, onConfirm, onCancel }) {
  const { isDark } = useTheme();

  // ── State (drives re-render / display only) ──────────────────
  const [renderTick, setRenderTick] = useState(0); // increment to force re-render
  const [capturing, setCapturing]   = useState(false);

  // ── Refs (source of truth — never stale inside PanResponder) ─
  const pathsRef   = useRef([]); // completed path strings
  const currentRef = useRef(''); // active path string being drawn
  const layoutRef  = useRef({ width: 360, height: 220 });

  // ── Theme colours ─────────────────────────────────────────────
  const borderColor = isDark ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.18)';
  const textMain    = isDark ? '#F8FAFC' : '#0F172A';
  const textMuted   = isDark ? '#94A3B8' : '#64748B';

  // ── PanResponder ─────────────────────────────────────────────
  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder:  () => true,

      onPanResponderGrant: evt => {
        const { locationX, locationY } = evt.nativeEvent;
        currentRef.current = `M${locationX.toFixed(1)},${locationY.toFixed(1)}`;
        setRenderTick(t => t + 1); // trigger re-render to show start point
      },

      onPanResponderMove: evt => {
        const { locationX, locationY } = evt.nativeEvent;
        currentRef.current += ` L${locationX.toFixed(1)},${locationY.toFixed(1)}`;
        setRenderTick(t => t + 1); // re-render to show stroke progress
      },

      onPanResponderRelease: () => {
        if (currentRef.current) {
          pathsRef.current = [...pathsRef.current, currentRef.current];
          currentRef.current = '';
          setRenderTick(t => t + 1);
        }
      },
    }),
  ).current;

  // ── Actions ───────────────────────────────────────────────────
  const clearSignature = useCallback(() => {
    pathsRef.current   = [];
    currentRef.current = '';
    setRenderTick(t => t + 1);
  }, []);

  const confirmSignature = useCallback(() => {
    const paths = pathsRef.current;
    if (paths.length === 0) return;
    setCapturing(true);
    try {
      const { width, height } = layoutRef.current;
      const uri = buildSvgUri(paths, Math.round(width), Math.round(height));
      onConfirm(uri);
    } catch (e) {
      console.warn('SignaturePad export error:', e);
      onConfirm(null);
    } finally {
      setCapturing(false);
    }
  }, [onConfirm]);

  const handleCancel = useCallback(() => {
    pathsRef.current   = [];
    currentRef.current = '';
    setRenderTick(0);
    onCancel();
  }, [onCancel]);

  // Derived display values (read from refs, keyed off renderTick)
  const displayPaths   = pathsRef.current;
  const displayCurrent = currentRef.current;
  const hasStrokes     = displayPaths.length > 0 || displayCurrent.length > 0;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleCancel}
    >
      <View style={styles.overlay}>
        <View style={[styles.sheet, { backgroundColor: isDark ? '#141F33' : '#FFFFFF' }]}>

          {/* Handle */}
          <View style={styles.handle} />

          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={[styles.title, { color: textMain }]}>Client Signature</Text>
              <Text style={[styles.subtitle, { color: textMuted }]}>
                Draw signature in the box below
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleCancel}
              style={[
                styles.closeBtn,
                { backgroundColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)' },
              ]}
            >
              <Ionicons name="close" size={18} color={textMuted} />
            </TouchableOpacity>
          </View>

          {/* Drawing canvas — PanResponder on the wrapping View */}
          <View
            style={[styles.canvasWrap, { borderColor, backgroundColor: '#FFFFFF' }]}
            onLayout={e => {
              layoutRef.current = {
                width:  e.nativeEvent.layout.width,
                height: e.nativeEvent.layout.height,
              };
            }}
            {...panResponder.panHandlers}
          >
            <Svg
              width="100%"
              height="100%"
              style={StyleSheet.absoluteFill}
            >
              {/* Explicit white background so SVG export always has white bg */}
              <Rect x="0" y="0" width="100%" height="100%" fill="white" />

              {/* Completed strokes */}
              {displayPaths.map((d, i) => (
                <Path
                  key={i}
                  d={d}
                  stroke="#0F172A"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              ))}

              {/* Active stroke */}
              {displayCurrent.length > 0 && (
                <Path
                  d={displayCurrent}
                  stroke="#0F172A"
                  strokeWidth={2.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  fill="none"
                />
              )}
            </Svg>

            {/* Placeholder hint shown only before first stroke */}
            {!hasStrokes && (
              <View style={styles.placeholder} pointerEvents="none">
                <Ionicons name="create-outline" size={30} color="rgba(0,0,0,0.13)" />
                <Text style={styles.placeholderText}>Sign here</Text>
              </View>
            )}
          </View>

          {/* Signature line */}
          <View
            style={[
              styles.signLine,
              { borderColor: isDark ? 'rgba(255,255,255,0.15)' : 'rgba(0,0,0,0.15)' },
            ]}
          >
            <Text style={[styles.signLineLabel, { color: textMuted }]}>
              × Signature above
            </Text>
          </View>

          {/* Buttons */}
          <View style={styles.actions}>
            <TouchableOpacity
              style={[
                styles.clearBtn,
                {
                  borderColor,
                  backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.04)',
                },
              ]}
              onPress={clearSignature}
              activeOpacity={0.7}
            >
              <Ionicons name="refresh" size={16} color={textMuted} />
              <Text style={[styles.clearBtnText, { color: textMuted }]}>Clear</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.confirmBtn, (!hasStrokes || capturing) && { opacity: 0.45 }]}
              onPress={confirmSignature}
              disabled={!hasStrokes || capturing}
              activeOpacity={0.82}
            >
              {capturing ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Ionicons name="checkmark" size={18} color="#fff" />
              )}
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
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(150,150,150,0.4)',
    alignSelf: 'center',
    marginBottom: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  title:    { fontSize: 20, fontWeight: '800' },
  subtitle: { fontSize: 13, marginTop: 3 },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
  },
  canvasWrap: {
    borderWidth: 1.5,
    borderRadius: 14,
    height: 220,
    overflow: 'hidden',
  },
  placeholder: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  placeholderText: {
    fontSize: 14,
    fontWeight: '500',
    color: 'rgba(0,0,0,0.18)',
  },
  signLine: {
    borderTopWidth: 1,
    marginTop: 8,
    paddingTop: 6,
    alignItems: 'flex-start',
  },
  signLineLabel: { fontSize: 11, fontWeight: '500', marginLeft: 4 },
  actions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 16,
  },
  clearBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 18,
  },
  clearBtnText: { fontSize: 14, fontWeight: '600' },
  confirmBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#10B981',
    borderRadius: 12,
    paddingVertical: 14,
  },
  confirmBtnText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
