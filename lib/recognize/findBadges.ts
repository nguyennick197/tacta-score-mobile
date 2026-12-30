import { findBlobs, forEachPixel } from '../vision/blobs.ts';
import type { RgbaImage } from '../vision/detectDots.ts';
import { judgePixels, type Patch } from './pixels.ts';

/** A badge found in the photo: the starting point for locating one card. */
export interface Seed {
  x: number;
  y: number;
  ref: number;
  patch: Patch;
}

/**
 * The numbered badge is an isolated bright patch on black card stock, and legal
 * play never covers it, so there is one per card however crowded the table is.
 */
export function findBadges(img: RgbaImage, scaleAt: (x: number, y: number) => number): Seed[] {
  const { width, height, data } = img;
  const n = width * height;
  const hi = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) hi[i] = Math.max(data[p], data[p + 1], data[p + 2]);

  const seeds: Seed[] = [];
  for (const t of [160, 125, 95, 70]) {
    for (const blob of findBlobs(hi, width, height, t, 1, n).sort((a, b) => a.first - b.first)) {
      const { x0, y0, x1, y1, area } = blob;
      const w = x1 - x0 + 1;
      const h = y1 - y0 + 1;
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      const unit = scaleAt(cx, cy);
      const minSide = 14 * unit;
      const maxSide = 34 * unit;
      if (w < minSide || h < minSide || w > maxSide || h > maxSide) continue;
      if (w > h * 1.7 || h > w * 1.7 || area < w * h * 0.25) continue;
      // The local brightness of white.
      let white = 0;
      forEachPixel(hi, width, t, blob, (i) => {
        white = Math.max(white, Math.min(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]));
      });
      if (white < 60) continue;
      let dark = 0;
      for (let k = 0; k < 32; k++) {
        const x = Math.round(cx + 19 * unit * Math.cos(k * 0.19635));
        const y = Math.round(cy + 19 * unit * Math.sin(k * 0.19635));
        if (x < 0 || y < 0 || x >= width || y >= height || hi[y * width + x] < white * 0.45) dark++;
      }
      if (dark < 22) continue;
      if (seeds.some((q) => Math.hypot(q.x - cx, q.y - cy) < 14 * unit)) continue;
      seeds.push({ x: cx, y: cy, ref: white, patch: judgePixels(img, cx, cy, 105 * unit, white) });
    }
  }
  return seeds;
}
