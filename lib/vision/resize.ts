import type { RgbaImage } from './detectDots.ts';

/**
 * Averages exact areas: source pixels on a boundary count towards both sides.
 * Giving them to one side only would make straight card edges wobble.
 */
export function resize(img: RgbaImage, factor: number): RgbaImage {
  const width = Math.round(img.width * factor);
  const height = Math.round(img.height * factor);
  // Each source column falls in one output column, or is split over two.
  const split = (from: number, to: number) => {
    const first = new Int32Array(from);
    const share = new Float32Array(from);
    for (let i = 0; i < from; i++) {
      const lo = (i * to) / from;
      const hi = ((i + 1) * to) / from;
      first[i] = Math.min(to - 1, Math.floor(lo + 1e-6));
      share[i] = Math.min(1, (first[i] + 1 - lo) / (hi - lo));
    }
    return { first, share };
  };
  const cols = split(img.width, width);
  const rows = split(img.height, height);
  const stride = (width + 1) * 3;
  const sums = new Float32Array(stride * (height + 1));
  const line = new Float32Array(stride);
  let p = 0;
  for (let y = 0; y < img.height; y++) {
    line.fill(0);
    for (let x = 0; x < img.width; x++, p += 4) {
      const o = cols.first[x] * 3;
      const near = cols.share[x];
      const far = 1 - near;
      const r = img.data[p];
      const g = img.data[p + 1];
      const b = img.data[p + 2];
      line[o] += r * near;
      line[o + 1] += g * near;
      line[o + 2] += b * near;
      line[o + 3] += r * far;
      line[o + 4] += g * far;
      line[o + 5] += b * far;
    }
    const o = rows.first[y] * stride;
    const near = rows.share[y];
    for (let i = 0; i < stride; i++) {
      sums[o + i] += line[i] * near;
      sums[o + stride + i] += line[i] * (1 - near);
    }
  }
  const area = (img.width / width) * (img.height / height);
  const data = new Uint8Array(width * height * 4);
  for (let y = 0, o = 0; y < height; y++) {
    for (let x = 0; x < width; x++, o += 4) {
      const i = y * stride + x * 3;
      data[o] = Math.min(255, sums[i] / area + 0.5);
      data[o + 1] = Math.min(255, sums[i + 1] / area + 0.5);
      data[o + 2] = Math.min(255, sums[i + 2] / area + 0.5);
      data[o + 3] = 255;
    }
  }
  return { width, height, data };
}
