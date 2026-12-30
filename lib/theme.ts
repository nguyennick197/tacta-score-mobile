import { Platform } from 'react-native';

import type { TactaColor } from './vision/colors.ts';

/** Flat colors only: lilac, butter and plum. */
export const theme = {
  bg: '#FFFFFF',
  /** Home, headers and totals. Use `text` on it, as `muted` is too faint there. */
  brand: '#CDBCEB',
  panel: '#F4EFFB',
  /** Dividers and small buttons. */
  line: '#E2D7F3',
  /** Marks the winner. */
  highlight: '#FFF0A8',
  text: '#3A2358',
  muted: '#6B5A85',
  warn: '#8A4B00',
  font: Platform.select({ ios: 'Rockwell', default: 'serif' }),
};

/** Behind photos, the rebuilt board and the camera: dark, so that card colors are easy to judge. */
export const stage = {
  bg: '#0B0B10',
  text: '#FFFFFF',
  warn: '#FFD34D',
  good: '#7CE38B',
};

/** `mark` is a lighter tint, legible as an outline on top of the card colour. */
export const CARD: Record<TactaColor, { name: string; fill: string; mark: string }> = {
  blue: { name: 'Blue', fill: '#2F9FE0', mark: '#8FE3FF' },
  green: { name: 'Green', fill: '#5DB52F', mark: '#D4FF9E' },
  orange: { name: 'Orange', fill: '#F5A21B', mark: '#FFE9A8' },
  pink: { name: 'Pink', fill: '#EC3E9C', mark: '#FFC2E4' },
  purple: { name: 'Purple', fill: '#5B49B8', mark: '#D0C4FF' },
  red: { name: 'Red', fill: '#E8322B', mark: '#FFC0B8' },
};
