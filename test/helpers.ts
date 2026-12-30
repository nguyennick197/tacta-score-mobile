import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import type { PlacedCard } from '../lib/board/layout.ts';
import type { RgbaImage } from '../lib/vision/detectDots.ts';

const { PNG } = createRequire(import.meta.url)('pngjs');

/** A card on a board, blue and upright at the origin unless told otherwise. */
export const place = (key: string, cardId: string, more: Partial<PlacedCard> = {}): PlacedCard => ({
  key, cardId, color: 'blue', flipped: false, x: 0, y: 0, angle: 0, ...more,
});

export const load = (name: string): RgbaImage =>
  PNG.sync.read(readFileSync(path.join(import.meta.dirname, 'fixtures', name)));

/** Simulates lighting: per-channel gain plus an optional left-to-right shadow. */
export function relight(img: RgbaImage, gain: [number, number, number], shadow = 1): RgbaImage {
  const data = new Uint8ClampedArray(img.data);
  for (let i = 0; i < data.length; i += 4) {
    const t = ((i / 4) % img.width) / img.width;
    const s = shadow + (1 - shadow) * t;
    for (let c = 0; c < 3; c++) data[i + c] *= gain[c] * s;
  }
  return { ...img, data };
}

/** Redraws a picture; `source` says where in the original each pixel comes from. */
function redraw(
  img: RgbaImage,
  width: number,
  height: number,
  source: (x: number, y: number) => [number, number],
): RgbaImage {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0, o = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [sx, sy] = source(x, y);
      const u = Math.max(0, Math.min(img.width - 1.001, sx));
      const v = Math.max(0, Math.min(img.height - 1.001, sy));
      const i = (Math.floor(v) * img.width + Math.floor(u)) * 4;
      const below = i + img.width * 4;
      const fx = u % 1;
      const fy = v % 1;
      for (let c = 0; c < 4; c++, o++) {
        const upper = img.data[i + c] * (1 - fx) + img.data[i + c + 4] * fx;
        const lower = img.data[below + c] * (1 - fx) + img.data[below + c + 4] * fx;
        data[o] = upper * (1 - fy) + lower * fy;
      }
    }
  }
  return { width, height, data };
}

/** The same picture with more pixels, as a phone camera would deliver it. */
export const enlarge = (img: RgbaImage, factor: number) =>
  redraw(img, Math.round(img.width * factor), Math.round(img.height * factor), (x, y) => [
    (x + 0.5) / factor - 0.5,
    (y + 0.5) / factor - 0.5,
  ]);

/** The same table with the camera leaning over, so one end is further away. */
export const lean = (img: RgbaImage, amount: number) => {
  const { width, height } = img;
  return redraw(img, width, height, (x, y) => {
    const u = x / width - 0.5;
    const v = y / height - 0.5;
    const depth = 1 + amount * v;
    return [(u / depth + 0.5) * width, (v / depth + 0.5) * height];
  });
};
