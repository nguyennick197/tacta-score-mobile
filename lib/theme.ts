import { StyleSheet } from 'react-native';

import type { TactaColor } from './vision/colors.ts';

export const theme = {
  bg: '#0B0B10',
  panel: '#17171F',
  line: '#2C2C38',
  text: '#FFFFFF',
  muted: '#A3A3B2',
  warn: '#FFD34D',
};

/** `mark` is a lighter tint, legible as an outline on top of the card colour. */
export const CARD: Record<TactaColor, { name: string; fill: string; mark: string; symbol: number }> = {
  blue: { name: 'Blue', fill: '#2F9FE0', mark: '#8FE3FF', symbol: require('../assets/symbols/blue.png') },
  green: { name: 'Green', fill: '#5DB52F', mark: '#D4FF9E', symbol: require('../assets/symbols/green.png') },
  orange: { name: 'Orange', fill: '#F5A21B', mark: '#FFE9A8', symbol: require('../assets/symbols/orange.png') },
  pink: { name: 'Pink', fill: '#EC3E9C', mark: '#FFC2E4', symbol: require('../assets/symbols/pink.png') },
  purple: { name: 'Purple', fill: '#5B49B8', mark: '#D0C4FF', symbol: require('../assets/symbols/purple.png') },
  red: { name: 'Red', fill: '#E8322B', mark: '#FFC0B8', symbol: require('../assets/symbols/red.png') },
};

/** Shared look of the panel below the photo or board. */
export const panel = StyleSheet.create({
  box: { padding: 12, gap: 10, backgroundColor: theme.bg, borderTopWidth: 1, borderColor: theme.line },
  hint: { color: theme.muted, fontSize: 14, lineHeight: 19 },
});
