// Windows APK builds: SDK 58's Reanimated and Gesture Handler keep sources so deep that CMake's object paths pass
// Windows' 260-character limit (ninja: "mkdir(...)" or "Filename longer than 260 characters"). Expo sets
// CMAKE_OBJECT_PATH_MAX to 1024 for every module; 256 makes CMake hash the long object paths so they stay under 260.
// shortcut: 256 fits this project's folder (C:\Users\WEB-DEV\TechSupportApp); a deeper folder needs long paths turned
// on in Windows (admin) plus `android.cmakeVersion` (see expo-modules-autolinking's ExpoRootProjectPlugin.kt).
const { withGradleProperties } = require('expo/config-plugins');

const KEY = 'expo.android.cmakeObjectPathMax';

module.exports = (config) =>
  withGradleProperties(config, (c) => {
    c.modResults = c.modResults.filter((p) => !(p.type === 'property' && p.key === KEY));
    c.modResults.push({ type: 'property', key: KEY, value: '256' });
    return c;
  });
