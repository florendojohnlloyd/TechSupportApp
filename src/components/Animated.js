/**
 * Animated.js — animation components using React Native's built-in Animated API.
 * Replaced react-native-reanimated to fix black screen crash on production builds.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, Text, Easing, Modal, View, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

const AnimatedLinearGradient = Animated.createAnimatedComponent(LinearGradient);

/**
 * AnimatedCard — fades in and slides up on mount.
 * Use `index` to stagger a list of cards.
 */
export function AnimatedCard({ children, index = 0, delay, style, distance = 18, duration = 420 }) {
  const progress = useRef(new Animated.Value(0)).current;
  const startDelay = delay != null ? delay : index * 80;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      duration,
      delay: startDelay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, []);

  const opacity = progress;
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [distance, 0],
  });

  return (
    <Animated.View style={[style, { opacity, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  );
}

/**
 * PressableScale — scales down slightly on press for tactile feedback.
 */
export function PressableScale({ children, onPress, style, scaleTo = 0.96, disabled, ...rest }) {
  const scale = useRef(new Animated.Value(1)).current;

  const onPressIn = () => {
    Animated.spring(scale, {
      toValue: scaleTo,
      damping: 15,
      stiffness: 300,
      useNativeDriver: true,
    }).start();
  };

  const onPressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      damping: 15,
      stiffness: 300,
      useNativeDriver: true,
    }).start();
  };

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        onPress={onPress}
        disabled={disabled}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        style={style}
        {...rest}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}

/**
 * AnimatedCounter — counts up from 0 to `value` on mount.
 */
export function AnimatedCounter({ value = 0, style, duration = 900, delay = 0, suffix = '', prefix = '' }) {
  const [display, setDisplay] = React.useState(0);

  useEffect(() => {
    const start = Date.now();
    const target = Number(value) || 0;
    const tick = () => {
      const elapsed = Date.now() - start - delay;
      if (elapsed < 0) { requestAnimationFrame(tick); return; }
      const t = Math.min(1, elapsed / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(Math.round(eased * target));
      if (t < 1) requestAnimationFrame(tick);
      else setDisplay(target);
    };
    const timer = setTimeout(() => requestAnimationFrame(tick), delay);
    return () => clearTimeout(timer);
  }, [value]);

  return <Text style={style}>{prefix}{display}{suffix}</Text>;
}

/**
 * GradientView — thin wrapper around LinearGradient with sensible defaults.
 */
export function GradientView({ colors, start, end, style, children }) {
  return (
    <LinearGradient
      colors={colors}
      start={start || { x: 0, y: 0 }}
      end={end || { x: 1, y: 1 }}
      style={style}
    >
      {children}
    </LinearGradient>
  );
}

/**
 * FadeIn — simple opacity fade for any child.
 */
export function FadeIn({ children, delay = 0, duration = 400, style }) {
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(opacity, {
      toValue: 1,
      duration,
      delay,
      easing: Easing.out(Easing.ease),
      useNativeDriver: true,
    }).start();
  }, []);

  return (
    <Animated.View style={[style, { opacity }]}>
      {children}
    </Animated.View>
  );
}

/**
 * HamburgerIcon — animates between ☰ (hamburger) and ✕ (close).
 * Pass `open={true}` to show X, `open={false}` for hamburger.
 * Tap calls `onPress`.
 */
export function HamburgerIcon({ open = false, onPress, color = '#F8FAFC', size = 26 }) {
  const anim = useRef(new Animated.Value(open ? 1 : 0)).current;

  useEffect(() => {
    Animated.timing(anim, {
      toValue: open ? 1 : 0,
      duration: 280,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [open]);

  const BAR_W = size;
  const BAR_H = Math.round(size * 0.1) + 1;
  const GAP   = Math.round(size * 0.28);

  // Top bar: moves down by GAP and rotates to 45deg
  const topY  = anim.interpolate({ inputRange: [0, 1], outputRange: [-GAP, 0] });
  const topR  = anim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] });

  // Bottom bar: moves up by GAP and rotates to -45deg
  const botY  = anim.interpolate({ inputRange: [0, 1], outputRange: [GAP, 0] });
  const botR  = anim.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-45deg'] });

  // Middle bar fades out
  const midOp = anim.interpolate({ inputRange: [0, 0.4, 1], outputRange: [1, 0, 0] });

  const bar = {
    width: BAR_W, height: BAR_H, borderRadius: BAR_H / 2,
    backgroundColor: color, position: 'absolute',
  };

  return (
    <TouchableOpacity
      onPress={onPress}
      hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
      activeOpacity={0.7}
    >
      <View style={{ width: size, height: size, justifyContent: 'center', alignItems: 'center' }}>
        <Animated.View style={[bar, { transform: [{ translateY: topY }, { rotate: topR }] }]} />
        <Animated.View style={[bar, { opacity: midOp }]} />
        <Animated.View style={[bar, { transform: [{ translateY: botY }, { rotate: botR }] }]} />
      </View>
    </TouchableOpacity>
  );
}

/**
 * ConfirmModal — styled in-app confirmation dialog with Cancel + Action buttons.
 * Use for destructive or irreversible actions (logout, approve, close, escalate).
 *
 * Props:
 *   visible       — boolean
 *   title         — string
 *   message       — string
 *   confirmLabel  — string  (default: "Confirm")
 *   cancelLabel   — string  (default: "Cancel")
 *   onConfirm     — () => void
 *   onCancel      — () => void
 *   variant       — 'danger' | 'warning' | 'info' | 'success'  (default: 'danger')
 */
export function ConfirmModal({
  visible, title, message,
  confirmLabel = 'Confirm', cancelLabel = 'Cancel',
  onConfirm, onCancel,
  variant = 'danger',
}) {
  const scale   = useRef(new Animated.Value(0.82)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(scale, { toValue: 1, damping: 18, stiffness: 260, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 200, easing: Easing.out(Easing.ease), useNativeDriver: true }),
      ]).start();
    } else {
      scale.setValue(0.82);
      opacity.setValue(0);
    }
  }, [visible]);

  const palette = {
    danger:  { icon: 'warning',            iconColor: '#F87171', ringColor: 'rgba(248,113,113,0.18)', btnBg: '#EF4444' },
    warning: { icon: 'alert-circle',        iconColor: '#FBBF24', ringColor: 'rgba(251,191,36,0.18)',  btnBg: '#F59E0B' },
    info:    { icon: 'information-circle',  iconColor: '#60A5FA', ringColor: 'rgba(96,165,250,0.18)',  btnBg: '#3B82F6' },
    success: { icon: 'checkmark-circle',    iconColor: '#34D399', ringColor: 'rgba(52,211,153,0.18)',  btnBg: '#10B981' },
  };
  const p = palette[variant] ?? palette.danger;

  return (
    <Modal transparent visible={visible} animationType="none" onRequestClose={onCancel}>
      <View style={confirmStyles.backdrop}>
        <TouchableOpacity activeOpacity={1} onPress={() => {}}>
          <Animated.View style={[confirmStyles.card, { opacity, transform: [{ scale }] }]}>

            <View style={[confirmStyles.iconRing, { backgroundColor: p.ringColor }]}>
              <Ionicons name={p.icon} size={40} color={p.iconColor} />
            </View>

            <Text style={confirmStyles.title}>{title}</Text>
            {!!message && <Text style={confirmStyles.message}>{message}</Text>}

            <View style={confirmStyles.divider} />

            <View style={confirmStyles.btnRow}>
              <TouchableOpacity style={confirmStyles.cancelBtn} onPress={onCancel} activeOpacity={0.8}>
                <Text style={confirmStyles.cancelBtnText}>{cancelLabel}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[confirmStyles.confirmBtn, { backgroundColor: p.btnBg }]} onPress={onConfirm} activeOpacity={0.82}>
                <Text style={confirmStyles.confirmBtnText}>{confirmLabel}</Text>
              </TouchableOpacity>
            </View>

          </Animated.View>
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

const confirmStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  card: {
    backgroundColor: '#1A2640',
    borderRadius: 24,
    paddingHorizontal: 28,
    paddingTop: 32,
    paddingBottom: 24,
    alignItems: 'center',
    width: '100%',
    maxWidth: 340,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.4,
    shadowRadius: 24,
    elevation: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  iconRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: {
    fontSize: 19,
    fontWeight: '800',
    color: '#F8FAFC',
    marginBottom: 10,
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  message: {
    fontSize: 14,
    color: '#94A3B8',
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 4,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignSelf: 'stretch',
    marginVertical: 20,
  },
  btnRow: {
    flexDirection: 'row',
    gap: 12,
    alignSelf: 'stretch',
  },
  cancelBtn: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  cancelBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#94A3B8',
  },
  confirmBtn: {
    flex: 1,
    borderRadius: 14,
    paddingVertical: 13,
    alignItems: 'center',
  },
  confirmBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#fff',
    letterSpacing: 0.3,
  },
});

/**
 * SuccessModal — styled in-app success/confirmation modal.
 * Replaces native Alert.alert for a polished, branded look.
 *
 * Props:
 *   visible     — boolean
 *   title       — string  (e.g. "Submitted")
 *   message     — string  (body text)
 *   onClose     — () => void
 *   variant     — 'success' | 'info' | 'warning'  (default: 'success')
 */
export function SuccessModal({ visible, title, message, onClose, variant = 'success' }) {
  const scale  = useRef(new Animated.Value(0.82)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (visible) {
      Animated.parallel([
        Animated.spring(scale, {
          toValue: 1,
          damping: 18,
          stiffness: 260,
          useNativeDriver: true,
        }),
        Animated.timing(opacity, {
          toValue: 1,
          duration: 200,
          easing: Easing.out(Easing.ease),
          useNativeDriver: true,
        }),
      ]).start();
    } else {
      // reset for next open
      scale.setValue(0.82);
      opacity.setValue(0);
    }
  }, [visible]);

  const palette = {
    success: { icon: 'checkmark-circle',   iconColor: '#10B981', ringColor: 'rgba(16,185,129,0.18)', btnBg: '#10B981', btnText: '#fff' },
    info:    { icon: 'information-circle',  iconColor: '#3B82F6', ringColor: 'rgba(59,130,246,0.18)', btnBg: '#3B82F6', btnText: '#fff' },
    warning: { icon: 'warning',             iconColor: '#F59E0B', ringColor: 'rgba(245,158,11,0.18)', btnBg: '#F59E0B', btnText: '#fff' },
  };
  const p = palette[variant] ?? palette.success;

  return (
    <Modal transparent visible={visible} animationType="none" onRequestClose={onClose}>
      {/* Backdrop */}
      <TouchableOpacity
        style={successStyles.backdrop}
        activeOpacity={1}
        onPress={onClose}
      >
        {/* Card — stop touch propagation so tapping card doesn't close */}
        <TouchableOpacity activeOpacity={1} onPress={() => {}}>
          <Animated.View style={[successStyles.card, { opacity, transform: [{ scale }] }]}>

            {/* Icon ring */}
            <View style={[successStyles.iconRing, { backgroundColor: p.ringColor }]}>
              <Ionicons name={p.icon} size={44} color={p.iconColor} />
            </View>

            {/* Text */}
            <Text style={successStyles.title}>{title}</Text>
            {!!message && (
              <Text style={successStyles.message}>{message}</Text>
            )}

            {/* Divider */}
            <View style={successStyles.divider} />

            {/* OK button */}
            <TouchableOpacity
              style={[successStyles.btn, { backgroundColor: p.btnBg }]}
              onPress={onClose}
              activeOpacity={0.82}
            >
              <Text style={[successStyles.btnText, { color: p.btnText }]}>OK</Text>
            </TouchableOpacity>

          </Animated.View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
}

const successStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  card: {
    backgroundColor: '#1A2640',
    borderRadius: 24,
    paddingHorizontal: 28,
    paddingTop: 32,
    paddingBottom: 24,
    alignItems: 'center',
    width: '100%',
    maxWidth: 340,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.4,
    shadowRadius: 24,
    elevation: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.08)',
  },
  iconRing: {
    width: 80,
    height: 80,
    borderRadius: 40,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 18,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: '#F8FAFC',
    marginBottom: 10,
    textAlign: 'center',
    letterSpacing: 0.2,
  },
  message: {
    fontSize: 14,
    color: '#94A3B8',
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 4,
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignSelf: 'stretch',
    marginVertical: 20,
  },
  btn: {
    alignSelf: 'stretch',
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: 'center',
  },
  btnText: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
});

export { Animated, AnimatedLinearGradient };
