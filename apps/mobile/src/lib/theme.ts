import { Platform } from 'react-native';

/** Gleiches Farbsystem wie das Web: dunkel, ein sparsam eingesetzter Akzent. */
export const C = {
  bg: '#0a0a0b',
  bg2: '#141416',
  bg3: '#1c1c20',
  line: '#2a2a30',
  text: '#f4f4f5',
  muted: '#a1a1aa',
  accent: '#d7ff3c',
  accentText: '#0a0a0b',
  danger: '#ff6b6b',
  ok: '#5ee38b',
  warn: '#ffc857',
} as const;

export const font = {
  display: Platform.select({ ios: 'System', default: 'sans-serif-condensed' }),
};

export const space = (n: number) => n * 4;
