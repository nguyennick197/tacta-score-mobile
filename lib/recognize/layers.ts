import { HALF_H, HALF_W } from '../board/cards.ts';
import { hueOf } from '../vision/colors.ts';
import type { RgbaImage } from '../vision/detectDots.ts';
import type { Draft } from './draft.ts';
import { EXPECTED, GRID, gridIndex, GRID_X, GRID_Y, SKIP, START_EXPECTED } from './grid.ts';
import type { Classify } from './inkColor.ts';
import { classSupport, FILL } from './pixels.ts';
import { cardToCard } from './pose.ts';

/** Cards close enough that they might overlap, as index pairs. */
export function overlappingPairs(drafts: Draft[]): [number, number][] {
  const pairs: [number, number][] = [];
  for (let i = 0; i < drafts.length; i++) {
    for (let j = i + 1; j < drafts.length; j++) {
      const p = drafts[i].pose;
      const q = drafts[j].pose;
      const reach = Math.hypot(HALF_W, HALF_H) * (Math.hypot(p.a, p.c) + Math.hypot(q.a, q.c));
      if (Math.hypot(p.cx - q.cx, p.cy - q.cy) < reach) pairs.push([i, j]);
    }
  }
  return pairs;
}

/** above[i] lists the cards lying on top of card i. */
export function findLayers(
  img: RgbaImage,
  drafts: Draft[],
  pairs: [number, number][],
  classify: Classify,
): number[][] {
  const calls: { top: number; under: number; lead: number }[] = [];
  const expectedAt = (d: Draft, i: number) =>
    d.color ? EXPECTED[d.reading][i] : START_EXPECTED[i];
  /** Support at one photo position for a card that expects class `k` there. */
  const support = (d: Draft, k: number, x: number, y: number) => {
    const o = (y * img.width + x) * 4;
    const [r, g, b] = [img.data[o], img.data[o + 1], img.data[o + 2]];
    const hi = Math.max(r, g, b) / d.seed.ref;
    const lo = Math.min(r, g, b) / d.seed.ref;
    // Ink of another color belongs to another card.
    if (k === FILL && classify(hueOf(r, g, b)) !== d.color) return 0;
    return classSupport(k, lo, hi);
  };
  for (const [i, j] of pairs) {
    const a = drafts[i];
    const b = drafts[j];
    let shared = 0;
    let lead = 0;
    const { cx, cy, a: xx, b: xy, c: yx, d: yy } = cardToCard(a.pose, b.pose);
    // Judge only where the two cards would look different.
    for (let g = 0; g < GRID; g++) {
      const X = GRID_X[g];
      const Y = GRID_Y[g];
      const bx = cx + xx * X + xy * Y;
      const by = cy + yx * X + yy * Y;
      if (Math.abs(bx) > HALF_W || Math.abs(by) > HALF_H) continue;
      const x = Math.round(a.pose.cx + a.pose.a * X + a.pose.b * Y);
      const y = Math.round(a.pose.cy + a.pose.c * X + a.pose.d * Y);
      if (x < 0 || y < 0 || x >= img.width || y >= img.height) continue;
      shared++;
      const ka = expectedAt(a, g);
      const kb = expectedAt(b, gridIndex(bx, by));
      if (ka === SKIP || kb === SKIP) continue;
      if (ka === kb && (ka !== FILL || a.color === b.color)) continue;
      lead += support(a, ka, x, y) - support(b, kb, x, y);
    }
    // Neighbours that merely touch have no order.
    if (shared < 40) continue;
    calls.push(lead >= 0 ? { top: i, under: j, lead } : { top: j, under: i, lead: -lead });
  }

  // A pile cannot loop, so accept the clearest calls first and turn around any
  // that would contradict them.
  const above: number[][] = drafts.map(() => []);
  const isAbove = (hi: number, lo: number): boolean => {
    const todo = [lo];
    const done = new Set<number>();
    while (todo.length) {
      for (const k of above[todo.pop()!]) {
        if (k === hi) return true;
        if (!done.has(k)) {
          done.add(k);
          todo.push(k);
        }
      }
    }
    return false;
  };
  for (const { top, under } of calls.sort((a, b) => b.lead - a.lead)) {
    if (isAbove(under, top)) above[top].push(under);
    else above[under].push(top);
  }
  return above;
}

/** Sets each card's `z` from the cards found on top of it. */
export function sortLayers(above: number[][], drafts: Draft[]) {
  // Longest chain of cards underneath.
  const below: number[][] = drafts.map(() => []);
  above.forEach((list, i) => list.forEach((j) => below[j].push(i)));
  const depth = new Map<number, number>();
  const visit = (i: number): number => {
    const known = depth.get(i);
    if (known !== undefined) return known;
    const z = Math.max(-1, ...below[i].map(visit)) + 1;
    depth.set(i, z);
    return z;
  };
  drafts.forEach((d, i) => (d.z = visit(i)));
}
