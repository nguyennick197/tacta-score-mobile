import { HALF_H, HALF_W, type Point } from '../board/cards.ts';

/** Maps card units to photo pixels: x = a*X + b*Y + cx, y = c*X + d*Y + cy. */
export interface Pose {
  cx: number;
  cy: number;
  a: number;
  b: number;
  c: number;
  d: number;
}

/**
 * How the camera shows a small patch of table: maps table directions (in card
 * units) to photo pixels, as [xx, xy, yx, yy]. `unit` is its overall scale.
 */
export interface View {
  m: readonly [number, number, number, number];
  unit: number;
}

/** The pose of an undistorted card lying at this angle on the table. */
export function lay({ m }: View, cx: number, cy: number, angle: number): Pose {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    cx,
    cy,
    a: m[0] * cos + m[1] * sin,
    b: m[1] * cos - m[0] * sin,
    c: m[2] * cos + m[3] * sin,
    d: m[3] * cos - m[2] * sin,
  };
}

/** Undoes the camera: the card's own axes as they lie on the table. */
export function onTable({ m }: View, { a, b, c, d }: Pose): [number, number, number, number] {
  const det = m[0] * m[3] - m[1] * m[2];
  return [
    (m[3] * a - m[1] * c) / det,
    (m[3] * b - m[1] * d) / det,
    (m[0] * c - m[2] * a) / det,
    (m[0] * d - m[2] * b) / det,
  ];
}

export const poseScale = (p: Pose) => Math.sqrt(Math.abs(p.a * p.d - p.b * p.c));

export const toCard = (p: Pose, x: number, y: number): Point => {
  const det = p.a * p.d - p.b * p.c;
  const dx = x - p.cx;
  const dy = y - p.cy;
  return [(p.d * dx - p.b * dy) / det, (p.a * dy - p.c * dx) / det];
};

export const toPhoto = (p: Pose, X: number, Y: number): Point => [
  p.cx + p.a * X + p.b * Y,
  p.cy + p.c * X + p.d * Y,
];

/** Maps one card's units straight to another's, for loops over many points. */
export const cardToCard = (from: Pose, to: Pose): Pose => {
  const det = to.a * to.d - to.b * to.c;
  const dx = from.cx - to.cx;
  const dy = from.cy - to.cy;
  return {
    cx: (to.d * dx - to.b * dy) / det,
    cy: (to.a * dy - to.c * dx) / det,
    a: (to.d * from.a - to.b * from.c) / det,
    b: (to.d * from.b - to.b * from.d) / det,
    c: (to.a * from.c - to.c * from.a) / det,
    d: (to.a * from.d - to.c * from.b) / det,
  };
};

export const onCard = ([X, Y]: Point) => Math.abs(X) <= HALF_W && Math.abs(Y) <= HALF_H;
