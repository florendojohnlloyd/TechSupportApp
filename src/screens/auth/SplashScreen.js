import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, Animated, Easing, Image } from 'react-native';

const BG = '#0B1120';
const PRIMARY = '#3B82F6';

export default function SplashScreen() {
  const scaleAnim = useRef(new Animated.Value(0.7)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const textOpacity = useRef(new Animated.Value(0)).current;
  const dot1 = useRef(new Animated.Value(0)).current;
  const dot2 = useRef(new Animated.Value(0)).current;
  const dot3 = useRef(new Animated.Value(0)).current;
  const glowAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.spring(scaleAnim, {
          toValue: 1,
          tension: 55,
          friction: 7,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 1,
          duration: 450,
          useNativeDriver: true,
        }),
      ]),
      Animated.timing(textOpacity, {
        toValue: 1,
        duration: 400,
        easing: Easing.out(Easing.ease),
        useNativeDriver: true,
      }),
      Animated.stagger(180, [
        Animated.timing(dot1, { toValue: 1, duration: 280, useNativeDriver: true }),
        Animated.timing(dot2, { toValue: 1, duration: 280, useNativeDriver: true }),
        Animated.timing(dot3, { toValue: 1, duration: 280, useNativeDriver: true }),
      ]),
    ]).start();

    // Subtle glow pulse on logo
    Animated.loop(
      Animated.sequence([
        Animated.timing(glowAnim, { toValue: 1.06, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(glowAnim, { toValue: 1, duration: 1200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    ).start();
  }, []);

  return (
    <View style={styles.container}>
      {/* Subtle background circles */}
      <View style={styles.circle1} />
      <View style={styles.circle2} />

      {/* ES PRINT Logo */}
      <Animated.View style={[styles.logoWrap, { opacity: opacityAnim, transform: [{ scale: Animated.multiply(scaleAnim, glowAnim) }] }]}>
        <Image
          source={require('../../../assets/brand-logo-light.png')}
          style={styles.logo}
          resizeMode="contain"
        />
      </Animated.View>

      {/* Tagline */}
      <Animated.View style={[styles.tagWrap, { opacity: textOpacity }]}>
        <Text style={styles.tagline}>Field Service Portal</Text>
      </Animated.View>

      {/* Loading dots */}
      <Animated.View style={[styles.dotsRow, { opacity: textOpacity }]}>
        {[dot1, dot2, dot3].map((dot, i) => (
          <Animated.View
            key={i}
            style={[
              styles.dot,
              { opacity: dot, transform: [{ translateY: dot.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] },
            ]}
          />
        ))}
      </Animated.View>

      <Text style={styles.version}>v1.0.0</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: BG,
    justifyContent: 'center',
    alignItems: 'center',
  },
  circle1: {
    position: 'absolute', width: 350, height: 350, borderRadius: 175,
    backgroundColor: 'rgba(59,130,246,0.07)', top: -80, right: -80,
  },
  circle2: {
    position: 'absolute', width: 280, height: 280, borderRadius: 140,
    backgroundColor: 'rgba(59,130,246,0.05)', bottom: -60, left: -60,
  },
  logoWrap: { marginBottom: 28 },
  logo: { width: 160, height: 160 },
  tagWrap: { alignItems: 'center', marginBottom: 36 },
  tagline: { fontSize: 14, color: 'rgba(255,255,255,0.55)', fontWeight: '500', letterSpacing: 0.5 },
  dotsRow: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  dot: {
    width: 8, height: 8, borderRadius: 4,
    backgroundColor: PRIMARY,
  },
  version: {
    position: 'absolute', bottom: 48,
    fontSize: 12, color: 'rgba(255,255,255,0.3)', fontWeight: '500',
  },
});
