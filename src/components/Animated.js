/**
 * Animated.js — animation components using React Native's built-in Animated API.
 * Replaced react-native-reanimated to fix black screen crash on production builds.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, Text, Easing } from 'react-native';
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

export { Animated, AnimatedLinearGradient };
