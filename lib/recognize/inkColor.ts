import { median } from '../math.ts';
import { classifyHue, hueOf, type TactaColor } from '../vision/colors.ts';
import type { Dot, RgbaImage } from '../vision/detectDots.ts';
import type { Draft } from './draft.ts';
import { DOT_SLACK, dotsOf, EXPECTED, GRID, gridIndex, gridX, gridY, isBadge } from './grid.ts';
import { FILL } from './pixels.ts';
import { onCard, toCard } from './pose.ts';
import { READINGS } from './templates.ts';

export type Classify = (hue: number) => TactaColor;

/**
 * Names a hue by the closest colour measured around this photo's own dots, so
 * tinted light shifts the yardstick along with the cards.
 */
export function calibrateColors(dots: readonly Dot[]): Classify {
  const known: { color: TactaColor; hue: number }[] = [];
  for (const color of new Set(dots.map((d) => d.color))) {
    // Red straddles 0 degrees, so take the median half a turn away.
    const h = dots.flatMap((d) => (d.color === color && d.hue !== undefined ? [(d.hue + 180) % 360] : []));
    if (h.length) known.push({ color, hue: (median(h) + 180) % 360 });
  }
  const table = Array.from({ length: 361 }, (_, hue) => {
    let best = classifyHue(hue % 360);
    let nearest = 35;
    for (const k of known) {
      const gap = Math.abs(k.hue - hue);
      const dist = Math.min(gap, 360 - gap);
      // Colours without any visible dot still need a fair share of the range.
      if (dist < nearest && (dist < 14 || known.some((q) => q.color === classifyHue(hue % 360)))) {
        nearest = dist;
        best = k.color;
      }
    }
    return best;
  });
  return (hue) => table[Math.round(hue)];
}

/**
 * Colour from the badge, which stays visible, plus the border and filled shapes.
 * Null means there is no ink at all, as on the starting card.
 */
export function inkColor(
  img: RgbaImage,
  d: Draft,
  classify: Classify,
  dots: readonly Dot[],
): { color: TactaColor | null; ink: number } {
  const { pose: p, seed } = d;
  const votes = new Map<TactaColor, number>();
  let badgeInk = 0;
  const add = (X: number, Y: number, weight: number) => {
    const x = Math.round(p.cx + p.a * X + p.b * Y);
    const y = Math.round(p.cy + p.c * X + p.d * Y);
    if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
    const o = (y * img.width + x) * 4;
    const [r, g, b] = [img.data[o], img.data[o + 1], img.data[o + 2]];
    const lo = Math.min(r, g, b) / seed.ref;
    const hi = Math.max(r, g, b) / seed.ref;
    // The blur between white lines and black card is faintly blue. It is far
    // less saturated than ink, so it gets no vote.
    const hue = hueOf(r, g, b);
    const minSaturation = hue > 180 && hue < 260 ? 0.3 : 0.2;
    if (lo > 0.6 || hi - lo < 0.12 || (hi - lo) / hi < minSaturation) return;
    if (weight > 1) badgeInk++;
    const color = classify(hue);
    votes.set(color, (votes.get(color) ?? 0) + weight);
  };
  for (let Y = -8; Y <= 8; Y++) for (let X = -8; X <= 8; X++) add(X, Y, 3);
  const ink = badgeInk / (17 * 17);
  if (ink < 0.08) return { color: null, ink };
  // A dot where this card should have one shows its color very reliably.
  for (const dot of dots) {
    const at = toCard(p, dot.x, dot.y);
    if (!onCard(at) || !d.sample.visible[gridIndex(at[0], at[1])]) continue;
    if (dotsOf(READINGS[d.reading]).some((q) => Math.hypot(q[0] - at[0], q[1] - at[1]) < DOT_SLACK))
      votes.set(dot.color, (votes.get(dot.color) ?? 0) + 300);
  }
  const e = EXPECTED[d.reading];
  for (let i = 0; i < GRID; i++) {
    if (e[i] !== FILL || !d.sample.visible[i] || isBadge(gridX(i), gridY(i))) continue;
    add(gridX(i), gridY(i), 1);
  }
  return { color: [...votes].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null, ink };
}
