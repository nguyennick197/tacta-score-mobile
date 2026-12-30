import {
  CARDS,
  DOT_R,
  HALF_H,
  HALF_W,
  OUTLINE,
  START_CARD,
  type CardDef,
  type Point,
} from '../board/cards.ts';
import { distToPath, inside } from './geometry.ts';
import { BLACK, FILL, WHITE } from './pixels.ts';

/** Sample points with the class each should have in the photo. */
export interface Template {
  x: Float32Array;
  y: Float32Array;
  k: Uint8Array;
}

class Points {
  x: number[] = [];
  y: number[] = [];
  k: number[] = [];
  add(x: number, y: number, k: number) {
    this.x.push(x);
    this.y.push(y);
    this.k.push(k);
  }
  path(pts: readonly Point[], step: number, k: number) {
    for (let i = 1; i < pts.length; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / step));
      for (let j = 0; j < n; j++) {
        const t = (j + 0.5) / n;
        this.add(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, k);
      }
    }
  }
  done(): Template {
    return { x: Float32Array.from(this.x), y: Float32Array.from(this.y), k: Uint8Array.from(this.k) };
  }
}

const rect = (inset: number): Point[] => {
  const x = HALF_W - inset;
  const y = HALF_H - inset;
  return [[-x, -y], [x, -y], [x, y], [-x, y], [-x, -y]];
};

/** Parts every card shares; used to find the position before the identity. */
export const FRAME = (() => {
  const p = new Points();
  p.path(rect(OUTLINE + 0.4), 3, WHITE);
  p.path(rect(1.9), 6, FILL);
  p.path([[-14, -16], [14, -16], [14, 21], [-14, 21], [-14, -16]], 4, BLACK);
  p.path([[-2, 14.5], [2, 14.5]], 1, WHITE);
  return p.done();
})();

/** Every nth point, for the coarse search. */
const thin = (t: Template, n: number): Template => ({
  x: t.x.filter((_, i) => i % n === 0),
  y: t.y.filter((_, i) => i % n === 0),
  k: t.k.filter((_, i) => i % n === 0),
});

export const COARSE_FRAME = thin(FRAME, 3);

function artwork(card: CardDef, flipped: boolean): Template {
  const p = new Points();
  const m = flipped ? -1 : 1;
  for (const s of card.shapes) {
    p.path(s.line.map(([x, y]) => [m * x, y] as const), 3, WHITE);
    for (const [x, y] of s.dots) {
      p.add(m * x, y, WHITE);
      for (let i = 0; i < 4; i++)
        p.add(m * x + 1.6 * Math.cos(i * 1.571), y + 1.6 * Math.sin(i * 1.571), WHITE);
    }
  }
  // The interior, on a grid that stays clear of anything with an edge.
  for (let y = -HALF_H + 9; y <= HALF_H - 9; y += 8) {
    for (let x = -HALF_W + 9; x <= HALF_W - 9; x += 8) {
      if (Math.abs(x) < 15 && y > -17 && y < 22) continue;
      if (card.shapes.some((s) => distToPath(s.line, x, y) < 3)) continue;
      const shape = card.shapes.find((s) => inside(s.polygon, x, y));
      if (shape?.dots.some(([dx, dy]) => Math.hypot(dx - x, dy - y) < DOT_R + 2)) continue;
      p.add(m * x, y, shape?.filled ? FILL : BLACK);
    }
  }
  return p.done();
}

/** One way to read a card: its identity and which side is up. */
export interface Reading {
  card: CardDef;
  flipped: boolean;
  template: Template;
}
export const READINGS: Reading[] = CARDS.flatMap((card) =>
  [false, true].map((flipped) => ({ card, flipped, template: artwork(card, flipped) })),
);

export const START_ART: Template = (() => {
  const p = new Points();
  p.path(rect(OUTLINE + 0.4), 3, WHITE);
  for (const s of START_CARD.shapes) p.path(s.line, 3, WHITE);
  p.path(rect(1.9), 5, BLACK);
  p.path([[-13, -13], [13, -13], [13, 13], [-13, 13], [-13, -13]], 3, BLACK);
  p.path([[-8.5, -8.5], [8.5, -8.5], [8.5, 8.5], [-8.5, 8.5], [-8.5, -8.5]], 2, WHITE);
  return p.done();
})();
