/**
 * BlurBottomSheet — reusable dimmed backdrop bottom-sheet modal.
 * Matches the ES PRINT field-service design (dark scrim + slide-up sheet).
 *
 * Note: uses a semi-transparent scrim (no native blur module) for maximum
 * compatibility and zero startup-crash risk.
 *
 * Props:
 *   visible (bool), onClose (fn), children, maxHeight (0-1 fraction, default 0.9)
 */
import React, { useEffect, useRef } from 'react';
import {
  Modal, View, StyleSheet, Animated, Dimensions, Pressable, KeyboardAvoidingView,
} from 'react-native';
import { useTheme } from '../context/ThemeContext';

const { height: SCREEN_H } = Dimensions.get('window');

export default function BlurBottomSheet({ visible, onClose, children, maxHeight = 0.9 }) {
  const { isDark } = useTheme();
  const translateY = useRef(new Animated.Value(SCREEN_H)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(translateY, { toValue: 0, damping: 22, stiffness: 180, useNativeDriver: true }),
        Animated.timing(backdropOpacity, { toValue: 1, duration: 240, useNativeDriver: true }),
      ]).start();
    } else {
      Animated.parallel([
        Animated.timing(translateY, { toValue: SCREEN_H, duration: 220, useNativeDriver: true }),
        Animated.timing(backdropOpacity, { toValue: 0, duration: 200, useNativeDriver: true }),
      ]).start();
    }
  }, [visible]);

  if (!visible) return null;

  const sheetBg = isDark ? '#141F33' : '#F0F4FF';
  const scrim = isDark ? 'rgba(3,7,18,0.82)' : 'rgba(15,23,42,0.45)';

  return (
    <Modal transparent animationType="none" visible statusBarTranslucent onRequestClose={onClose}>
      {/* Dimmed backdrop */}
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: scrim, opacity: backdropOpacity }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
      </Animated.View>

      {/* Sheet. The modal draws edge to edge, so Android doesn't shrink it for the keyboard: lift the sheet here. */}
      <KeyboardAvoidingView behavior="padding" style={styles.lift} pointerEvents="box-none">
        <Animated.View
          style={[
            styles.sheet,
            {
              backgroundColor: sheetBg,
              maxHeight: `${maxHeight * 100}%`,
              transform: [{ translateY }],
            },
          ]}
        >
          <View style={styles.handle} />
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  lift: { flex: 1, justifyContent: 'flex-end' },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    overflow: 'hidden',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 4,
  },
});
