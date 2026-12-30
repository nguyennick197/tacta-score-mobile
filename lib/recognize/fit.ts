import { HALF_H, HALF_W } from '../board/cards.ts';
import type { Patch } from './pixels.ts';
import { onTable, type Pose, type View } from './pose.ts';
import type { Template } from './templates.ts';

/** Mean agreement, 0..1. */
export function agreement(patch: Patch, t: Template, pose: Pose): number {
  const { w, h, p } = patch;
  const { a, b, c, d } = pose;
  // +0.5 so that truncating rounds to the nearest pixel.
  const cx = pose.cx - patch.x0 + 0.5;
  const cy = pose.cy - patch.y0 + 0.5;
  const tx = t.x;
  const ty = t.y;
  const tk = t.k;
  const count = tx.length;
  let sum = 0;
  // Usually the whole card is in reach, and then no point needs checking.
  const reachX = Math.abs(a) * HALF_W + Math.abs(b) * HALF_H;
  const reachY = Math.abs(c) * HALF_W + Math.abs(d) * HALF_H;
  if (cx >= reachX && cy >= reachY && cx + reachX < w && cy + reachY < h) {
    for (let i = 0; i < count; i++) {
      const X = tx[i];
      const Y = ty[i];
      sum += p[(((cy + c * X + d * Y) | 0) * w + ((cx + a * X + b * Y) | 0)) * 3 + tk[i]];
    }
    return sum / (255 * count);
  }
  let n = 0;
  for (let i = 0; i < count; i++) {
    const X = tx[i];
    const Y = ty[i];
    const x = cx + a * X + b * Y;
    const y = cy + c * X + d * Y;
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    sum += p[((y | 0) * w + (x | 0)) * 3 + tk[i]];
    n++;
  }
  return n < count * 0.4 ? 0 : sum / (255 * n);
}

/** Stiffness while the scale is still a guess, and once it is known. */
export const LOOSE = 0.15;
export const STIFF = 0.4;

interface RefineOptions {
  view: View;
  /** Step sizes in card units, coarse to fine. */
  steps: readonly number[];
  /** Also allow the skew of a tilted camera. */
  affine?: boolean;
  /** Strength of the pull towards how a real card would look from this camera. */
  stiffness?: number;
}

export interface Fit {
  pose: Pose;
  score: number;
}

/** Hill-climbs the pose until the templates agree best with the photo. */
export function refine(
  patch: Patch,
  templates: readonly Template[],
  start: Pose,
  { view, steps, affine = false, stiffness = LOOSE }: RefineOptions,
): Fit {
  const total = (p: Pose) => {
    let s = 0;
    for (const t of templates) s += agreement(patch, t, p);
    const [a, b, c, d] = onTable(view, p);
    const w = Math.hypot(a, c);
    const h = Math.hypot(b, d);
    const skew = (a * b + c * d) / (w * h);
    const strain = Math.abs(Math.log(w)) + Math.abs(Math.log(h)) + Math.abs(skew);
    return s / templates.length - stiffness * strain;
  };
  let pose = start;
  let score = total(pose);
  for (const step of steps) {
    const shift = step * view.unit;
    const turn = step / 60;
    for (let round = 0; round < 6; round++) {
      let improved = false;
      const { cx, cy, a, b, c, d } = pose;
      const tries: Pose[] = [
        { ...pose, cx: cx + shift },
        { ...pose, cx: cx - shift },
        { ...pose, cy: cy + shift },
        { ...pose, cy: cy - shift },
        { cx, cy, a: a - turn * c, b: b - turn * d, c: c + turn * a, d: d + turn * b },
        { cx, cy, a: a + turn * c, b: b + turn * d, c: c - turn * a, d: d - turn * b },
      ];
      for (const s of [1 + turn, 1 - turn]) {
        tries.push({ cx, cy, a: a * s, b: b * s, c: c * s, d: d * s });
        if (affine) {
          tries.push({ cx, cy, a: a * s, b, c: c * s, d });
          tries.push({ cx, cy, a, b: b * s, c, d: d * s });
          const q = (s - 1) * 0.7;
          tries.push({ cx, cy, a, b: b + q * a, c, d: d + q * c });
        }
      }
      for (const t of tries) {
        const v = total(t);
        if (v > score + 1e-6) {
          score = v;
          pose = t;
          improved = true;
        }
      }
      if (!improved) break;
    }
  }
  return { pose, score };
}
