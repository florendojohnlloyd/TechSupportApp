import React, { useEffect, useState } from 'react';
import { useTheme } from '../context/ThemeContext';

// react-native-web's 'System' font, so the field matches the Text around it.
const SYSTEM_FONT = '-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif';

/**
 * The browser's own date field, for the web build only: @react-native-community/datetimepicker renders nothing there.
 * value, min and max are local days ('YYYY-MM-DD'); onChange gets the picked day the same way.
 * Without min/max it keeps to Android's own date picker range. style is the screen's text style for the date.
 */
export default function WebDateInput({ value, min = '1900-01-01', max = '2100-12-31', onChange, label, style }) {
  const { isDark } = useTheme();
  // What is typed stays here until it is a whole day inside min/max, so a half-typed year (0002…) or a day
  // the calendar would not offer never reaches the screen.
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <input
      type="date"
      aria-label={label}
      value={text}
      min={min}
      max={max}
      onChange={(e) => {
        const v = e.target.value;
        setText(v);
        if (/^\d{4}-\d{2}-\d{2}$/.test(v) && v >= min && v <= max) onChange(v);
      }}
      onBlur={() => setText(value)} // a typed day it refused goes back to the one kept
      style={{
        flex: 1, minWidth: 0, alignSelf: 'stretch', padding: 0, border: 'none', background: 'transparent',
        fontFamily: SYSTEM_FONT, colorScheme: isDark ? 'dark' : 'light', ...style,
      }}
    />
  );
}
