export const TACTA_COLORS = ['blue', 'green', 'orange', 'pink', 'purple', 'red'] as const;
export type TactaColor = (typeof TACTA_COLORS)[number];
export type Scores = Record<TactaColor, number>;

/** Points per color: every visible dot is worth one. */
export function scoreDots(dots: readonly { color: TactaColor }[]): Scores {
  const scores = Object.fromEntries(TACTA_COLORS.map((c) => [c, 0])) as Scores;
  for (const d of dots) scores[d.color]++;
  return scores;
}

/** Hue in degrees [0, 360). Grey input returns 0; check saturation first. */
export function hueOf(r: number, g: number, b: number): number {
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h *= 60;
  return h < 0 ? h + 360 : h;
}

/** Default boundary between blue (below) and purple (above). */
const DEFAULT_BLUE_PURPLE_SPLIT = 218;

export function classifyHue(
  hue: number,
  bluePurpleSplit = DEFAULT_BLUE_PURPLE_SPLIT,
): TactaColor {
  if (hue < 22 || hue >= 345) return 'red';
  if (hue < 66) return 'orange';
  if (hue < 172) return 'green';
  if (hue < bluePurpleSplit) return 'blue';
  if (hue < 300) return 'purple';
  return 'pink';
}

/**
 * Blue and purple are the closest pair and drift with white balance. When the
 * photo contains two clear hue groups, split them at the gap between the groups
 * instead of at a fixed hue.
 */
export function findBluePurpleSplit(hues: number[]): number {
  const h = hues.filter((x) => x >= 172 && x < 300).sort((a, b) => a - b);
  if (h.length === 0) return DEFAULT_BLUE_PURPLE_SPLIT;
  // Without a clear gap there is only one of the two colors, so keep it whole.
  const isPurple = h[h.length >> 1] >= DEFAULT_BLUE_PURPLE_SPLIT;
  let best = 0;
  let split = isPurple ? h[0] - 1 : h[h.length - 1] + 1;
  for (let i = 1; i < h.length; i++) {
    const gap = h[i] - h[i - 1];
    const mid = (h[i] + h[i - 1]) / 2;
    if (gap > best && gap >= 8 && mid >= 203 && mid <= 236) {
      best = gap;
      split = mid;
    }
  }
  return split;
}
