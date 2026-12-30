import type { TactaColor } from './vision/colors.ts';

export const theme = {
  bg: '#0B0B10',
  panel: '#17171F',
  line: '#2C2C38',
  text: '#FFFFFF',
  muted: '#A3A3B2',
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
