/**
 * SplashScreen — ES PRINT Technical Support Theme
 * Colors: Red (#E53E3E) + White + Dark (#0F0F0F)
 * Clean corporate tech feel — no circles, no rings, no particles
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Animated, Easing, Image, Dimensions,
} from 'react-native';

const { width: W, height: H } = Dimensions.get('window');

const RED      = '#E53E3E';
const RED2     = '#C53030';
const BG       = '#FFFFFF';
const WHITE    = '#FFFFFF';
const GRAY     = 'rgba(0,0,0,0.4)';

export default function SplashScreen() {
  // Logo
  const logoOpac  = useRef(new Animated.Value(0)).current;
  const logoScale = useRef(new Animated.Value(0.75)).current;
  const logoY     = useRef(new Animated.Value(-20)).current;

  // Red top bar
  const topBarW   = useRef(new Animated.Value(0)).current;

  // Red bottom bar
  const botBarW   = useRef(new Animated.Value(0)).current;

  // Scanning line (tech diagnostic feel)
  const scanY     = useRef(new Animated.Value(0)).current;
  const scanOpac  = useRef(new Animated.Value(0)).current;

  // Company name
  const nameOpac  = useRef(new Animated.Value(0)).current;
  const nameY     = useRef(new Animated.Value(10)).current;

  // Subtitle
  const subOpac   = useRef(new Animated.Value(0)).current;

  // Progress bar
  const barProg   = useRef(new Animated.Value(0)).current;
  const barOpac   = useRef(new Animated.Value(0)).current;

  // Status text (typewriter-style cycling)
  const [statusText, setStatusText] = useState('');
  const STATUS_MSGS = [
    'Connecting to server...',
    'Loading ticket system...',
    'Syncing field data...',
    'Ready.',
  ];

  useEffect(() => {
    const wait = ms => new Promise(r => setTimeout(r, ms));

    async function play() {
      // 1. Red top + bottom bars slide in simultaneously
      Animated.parallel([
        Animated.timing(topBarW, {
          toValue: W, duration: 400,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
        Animated.timing(botBarW, {
          toValue: W, duration: 400,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: false,
        }),
      ]).start();

      await wait(250);

      // 2. Logo fades + slides up
      Animated.parallel([
        Animated.timing(logoOpac, { toValue: 1, duration: 400, useNativeDriver: true }),
        Animated.spring(logoScale, { toValue: 1, tension: 60, friction: 7, useNativeDriver: true }),
        Animated.spring(logoY,     { toValue: 0, tension: 60, friction: 7, useNativeDriver: true }),
      ]).start();

      await wait(350);

      // 3. Company name fades in
      Animated.parallel([
        Animated.timing(nameOpac, { toValue: 1, duration: 350, useNativeDriver: true }),
        Animated.spring(nameY,    { toValue: 0, tension: 80, friction: 8, useNativeDriver: true }),
      ]).start();

      await wait(250);

      // 4. Subtitle
      Animated.timing(subOpac, { toValue: 1, duration: 350, useNativeDriver: true }).start();

      await wait(300);

      // 5. Scanning line appears and sweeps
      Animated.timing(scanOpac, { toValue: 1, duration: 200, useNativeDriver: true }).start();
      Animated.loop(
        Animated.sequence([
          Animated.timing(scanY, {
            toValue: 1, duration: 1800,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(scanY, {
            toValue: 0, duration: 1800,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ])
      ).start();

      // 6. Progress bar
      Animated.timing(barOpac, { toValue: 1, duration: 200, useNativeDriver: true }).start();
      Animated.timing(barProg, {
        toValue: 1, duration: 2200,
        easing: Easing.bezier(0.4, 0, 0.2, 1),
        useNativeDriver: false,
      }).start();

      // 7. Status text cycling
      for (let i = 0; i < STATUS_MSGS.length; i++) {
        await wait(i === 0 ? 0 : 550);
        setStatusText(STATUS_MSGS[i]);
      }
    }

    play();
  }, []);

  const barW = barProg.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  // Scan line moves across the logo area (140px tall logo box)
  const scanTY = scanY.interpolate({
    inputRange:  [0, 1],
    outputRange: [-80, 80],
  });

  return (
    <View style={styles.container}>

      {/* ── Red top accent bar ── */}
      <Animated.View style={[styles.topBar, { width: topBarW }]} />

      {/* ── Main content ── */}
      <View style={styles.content}>

        {/* Logo with scan line */}
        <View style={styles.logoBox}>
          <Animated.Image
            source={require('../../../assets/es-red-black.png')}
            style={[
              styles.logo,
              {
                opacity:   logoOpac,
                transform: [
                  { scale:      logoScale },
                  { translateY: logoY },
                ],
              },
            ]}
            resizeMode="contain"
          />

          {/* Scanning line */}
          <Animated.View
            style={[
              styles.scanLine,
              {
                opacity:   scanOpac,
                transform: [{ translateY: scanTY }],
              },
            ]}
          />
        </View>

        {/* Subtitle */}
        <Animated.Text style={[styles.subtitle, { opacity: subOpac }]}>
          Technical Support System
        </Animated.Text>

        {/* Divider */}
        <Animated.View style={[styles.divider, { opacity: subOpac }]} />

        {/* Progress bar */}
        <Animated.View style={[styles.barWrap, { opacity: barOpac }]}>
          <View style={styles.barTrack}>
            <Animated.View style={[styles.barFill, { width: barW }]} />
          </View>
          {/* Status text */}
          <Text style={styles.statusText}>{statusText}</Text>
        </Animated.View>

      </View>

      {/* ── Red bottom accent bar ── */}
      <Animated.View style={[styles.botBar, { width: botBarW }]} />

      {/* Version */}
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

  // Red bars top/bottom
  topBar: {
    position: 'absolute',
    top: 0, left: 0,
    height: 4,
    backgroundColor: RED,
    shadowColor: RED,
    shadowOpacity: 0.8,
    shadowRadius: 10,
    elevation: 6,
  },
  botBar: {
    position: 'absolute',
    bottom: 0, left: 0,
    height: 4,
    backgroundColor: RED2,
    shadowColor: RED,
    shadowOpacity: 0.6,
    shadowRadius: 8,
    elevation: 4,
  },

  // Content
  content: {
    alignItems: 'center',
    width: '100%',
  },

  // Logo
  logoBox: {
    width: 260, height: 120,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
    marginBottom: 20,
  },
  logo: {
    width: 240, height: 110,
  },

  // Scan line
  scanLine: {
    position: 'absolute',
    left: 10, right: 10,
    height: 2,
    backgroundColor: RED,
    opacity: 0.6,
    shadowColor: RED,
    shadowOpacity: 1,
    shadowRadius: 8,
    elevation: 4,
    borderRadius: 1,
  },

  // Text
  companyName: {
    fontSize: 32,
    fontWeight: '900',
    color: '#111111',
    letterSpacing: 8,
    textAlign: 'center',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 12,
    color: 'rgba(0,0,0,0.45)',
    fontWeight: '600',
    letterSpacing: 3,
    textTransform: 'uppercase',
    textAlign: 'center',
    marginBottom: 24,
  },

  // Divider
  divider: {
    width: 40, height: 2,
    backgroundColor: RED,
    borderRadius: 1,
    marginBottom: 24,
    shadowColor: RED,
    shadowOpacity: 0.6,
    shadowRadius: 6,
    elevation: 3,
  },

  // Progress
  barWrap: {
    width: W * 0.55,
    alignItems: 'center',
  },
  barTrack: {
    width: '100%', height: 2,
    backgroundColor: 'rgba(0,0,0,0.08)',
    borderRadius: 1,
    overflow: 'hidden',
    marginBottom: 10,
  },
  barFill: {
    height: '100%',
    backgroundColor: RED,
    borderRadius: 1,
    shadowColor: RED,
    shadowOpacity: 0.5,
    shadowRadius: 4,
    elevation: 2,
  },
  statusText: {
    fontSize: 10,
    color: 'rgba(0,0,0,0.35)',
    letterSpacing: 1,
    fontWeight: '500',
    textAlign: 'center',
    minHeight: 14,
  },

  // Version
  version: {
    position: 'absolute',
    bottom: 20,
    fontSize: 11,
    color: 'rgba(0,0,0,0.25)',
    letterSpacing: 1,
  },
});
