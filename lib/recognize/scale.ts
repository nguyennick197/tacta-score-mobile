import type { Tilt } from '../board/layout.ts';
import { median } from '../math.ts';
import type { View } from './pose.ts';

export interface ScaleField {
  (x: number, y: number): number;
  view(x: number, y: number): View;
  tilt: Tilt;
}

/** Card size as a smooth function of position: log(size) is a plane. */
export function fitScale(
  seen: readonly { x: number; y: number; size: number }[],
  fallback: number,
): ScaleField {
  const mid = median(seen.map((d) => d.size), fallback);
  let pts = seen.map((d) => ({ x: d.x, y: d.y, v: Math.log(d.size / mid) }));
  let plane = { mx: 0, my: 0, m: 0, gx: 0, gy: 0 };
  for (let round = 0; round < 3 && pts.length >= 8; round++) {
    const n = pts.length;
    const mx = pts.reduce((s, p) => s + p.x, 0) / n;
    const my = pts.reduce((s, p) => s + p.y, 0) / n;
    const m = pts.reduce((s, p) => s + p.v, 0) / n;
    let xx = 0;
    let yy = 0;
    let xy = 0;
    let xv = 0;
    let yv = 0;
    for (const p of pts) {
      xx += (p.x - mx) ** 2;
      yy += (p.y - my) ** 2;
      xy += (p.x - mx) * (p.y - my);
      xv += (p.x - mx) * (p.v - m);
      yv += (p.y - my) * (p.v - m);
    }
    const det = xx * yy - xy * xy;
    if (det < 1e-3 * xx * yy) break;
    plane = { mx, my, m, gx: (xv * yy - yv * xy) / det, gy: (yv * xx - xv * xy) / det };
    const { gx, gy } = plane;
    const off = (p: (typeof pts)[number]) => Math.abs(p.v - m - gx * (p.x - mx) - gy * (p.y - my));
    const spread = median(pts.map(off));
    pts = pts.filter((p) => off(p) <= Math.max(0.01, 2.5 * spread));
  }
  const at = (x: number, y: number) =>
    mid * Math.exp(plane.m + plane.gx * (x - plane.mx) + plane.gy * (y - plane.my));
  // Under perspective, size falls off with depth to the power 3/2.
  const kx = (2 / 3) * plane.gx;
  const ky = (2 / 3) * plane.gy;
  const tilt: Tilt = { cx: plane.mx, cy: plane.my, kx, ky };
  const view = (x: number, y: number): View => {
    const dx = x - tilt.cx;
    const dy = y - tilt.cy;
    const w = Math.max(0.3, 1 + kx * dx + ky * dy);
    // Inverse derivative of `flatten`, rescaled to the size measured here.
    const f = [w - dx * kx, -dx * ky, -dy * kx, w - dy * ky];
    const det = f[0] * f[3] - f[1] * f[2];
    const unit = at(x, y);
    const g = unit / Math.sqrt(det);
    return { m: [f[3] * g, -f[1] * g, -f[2] * g, f[0] * g], unit };
  };
  return Object.assign(at, { view, tilt });
}
