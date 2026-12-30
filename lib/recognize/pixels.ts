import type { RgbaImage } from '../vision/detectDots.ts';

/** What a spot on a card can look like. Also the byte offsets within a `Patch`. */
export const WHITE = 0;
export const FILL = 1;
export const BLACK = 2;

/**
 * Where each class starts and is certain, relative to the local brightness of
 * white. `lo` and `hi` are a pixel's darkest and brightest channel.
 */
const WHITE_LO = [0.35, 0.7] as const;
const FILL_SPREAD = [0.12, 0.3] as const;
const FILL_LO = [0.55, 0.75] as const;
const BLACK_HI = [0.28, 0.45] as const;

const ramp = (v: number, lo: number, hi: number) => (v <= lo ? 0 : v >= hi ? 1 : (v - lo) / (hi - lo));

/**
 * The surroundings of one badge with every pixel already judged: three bytes for
 * how white, filled and black it is. Fitting reads each pixel hundreds of times,
 * so this is what makes it affordable on a phone.
 */
export interface Patch {
  x0: number;
  y0: number;
  w: number;
  h: number;
  p: Uint8Array;
}

/** How well one pixel fits class `k`, 0..1. */
export function classSupport(k: number, lo: number, hi: number): number {
  if (k === WHITE) return ramp(lo, ...WHITE_LO);
  if (k === BLACK) return 1 - ramp(hi, ...BLACK_HI);
  return ramp(hi - lo, ...FILL_SPREAD) * (1 - ramp(lo, ...FILL_LO));
}

/**
 * `classSupport` for all classes and every pixel in reach. Written out, because
 * a call per class and pixel is slow on a phone. `ref` is the local white.
 */
export function judgePixels(img: RgbaImage, cx: number, cy: number, reach: number, ref: number): Patch {
  const x0 = Math.max(0, Math.floor(cx - reach));
  const y0 = Math.max(0, Math.floor(cy - reach));
  const w = Math.min(img.width, Math.ceil(cx + reach)) - x0;
  const h = Math.min(img.height, Math.ceil(cy + reach)) - y0;
  const p = new Uint8Array(w * h * 3);
  const { data } = img;
  let i = 0;
  for (let y = y0; y < y0 + h; y++) {
    let o = (y * img.width + x0) * 4;
    for (let x = 0; x < w; x++, o += 4, i += 3) {
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      const hi = (r > g ? (r > b ? r : b) : g > b ? g : b) / ref;
      const lo = (r < g ? (r < b ? r : b) : g < b ? g : b) / ref;
      p[i + WHITE] = 255 * ramp(lo, WHITE_LO[0], WHITE_LO[1]);
      p[i + FILL] = 255 * ramp(hi - lo, FILL_SPREAD[0], FILL_SPREAD[1]) * (1 - ramp(lo, FILL_LO[0], FILL_LO[1]));
      p[i + BLACK] = 255 * (1 - ramp(hi, BLACK_HI[0], BLACK_HI[1]));
    }
  }
  return { x0, y0, w, h, p };
}
