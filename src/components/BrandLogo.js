import React from 'react';
import { Image } from 'react-native';
import { useTheme } from '../context/ThemeContext';

// ES PRINT logo — transparent PNG, adapts to theme:
// - dark backgrounds  -> brand-logo-light.png
// - light backgrounds -> brand-logo.png
// Square logo, no white background.
export default function BrandLogo({ width = 40, height = 40, style, onDark }) {
  const { isDark } = useTheme();
  // `onDark` forces the light variant (for use on gradient headers regardless of theme)
  const useLight = onDark != null ? onDark : isDark;
  const source = useLight
    ? require('../../assets/brand-logo-light.png')
    : require('../../assets/brand-logo.png');
  return <Image source={source} style={[{ width, height }, style]} resizeMode="contain" />;
}
