import { CARD_H, CARD_W, DOT_R, HALF_H, HALF_W, OUTLINE, START_CARD, type Point } from '../board/cards.ts';
import { BADGE_X, BADGE_Y, BADGES } from './badgeArt.ts';
import { distToPath, inside } from './geometry.ts';
import { BLACK, FILL, WHITE, type Patch } from './pixels.ts';
import { cardToCard, type Pose } from './pose.ts';
import { FRAME, READINGS, type Reading } from './templates.ts';

/**
 * Identifying cards. Every reading is judged at the same grid of points, so the
 * scores are directly comparable.
 */

const STEP = 2;
const COLS = Math.floor((CARD_W - 2) / STEP) + 1;
const ROWS = Math.floor((CARD_H - 2) / STEP) + 1;
// Private copies, because the loops here run millions of times per photo and
// reading an imported or exported constant in them is measurably slower.
const CELLS = COLS * ROWS;
const LEFT = 1 - HALF_W;
const TOP = 1 - HALF_H;
const RIGHT = HALF_W;
const BOTTOM = HALF_H;

export const GRID = CELLS;
export const gridX = (i: number) => (i % COLS) * STEP + LEFT;
export const gridY = (i: number) => Math.floor(i / COLS) * STEP + TOP;
/** The same as tables, for loops. */
export const GRID_X = Int8Array.from({ length: CELLS }, (_, i) => gridX(i));
export const GRID_Y = Int8Array.from({ length: CELLS }, (_, i) => gridY(i));
/** Points where a reading makes no prediction, next to the classes in pixels.ts. */
export const SKIP = 3;
const NO_CLASS = SKIP;
/** The badge is small but it alone names the card, so it counts for more. */
const BADGE_WEIGHT = 3;

export const isBadge = (x: number, y: number) =>
  x >= BADGE_X && x < BADGE_X + 25 && y >= BADGE_Y && y < BADGE_Y + 27;
/** The deck symbol sits below the badge, with bare card above: it says which way is up. */
const SYMBOL_Y = 14.7;
const isUprightCue = (x: number, y: number) => Math.abs(x) < 6 && Math.abs(Math.abs(y) - 16) <= 3;

function expectedClasses({ card, flipped }: Reading): Uint8Array {
  const out = new Uint8Array(CELLS);
  const badge = BADGES[card.id] as readonly string[] | undefined;
  for (let i = 0; i < CELLS; i++) {
    const px = gridX(i);
    const y = gridY(i);
    const symbol = Math.hypot(px, y - SYMBOL_Y);
    if (symbol < 5.5) {
      out[i] = symbol < 2.4 ? WHITE : SKIP;
      continue;
    }
    if (isBadge(px, y)) {
      // Digits read the same on both sides; only the shapes are mirrored.
      const mark = badge?.[y - BADGE_Y][px - BADGE_X];
      out[i] = mark === 'W' ? WHITE : mark === 'F' ? FILL : mark === 'K' ? BLACK : SKIP;
      continue;
    }
    const x = flipped ? -px : px;
    const edge = Math.min(HALF_W - Math.abs(x), HALF_H - Math.abs(y));
    const outline = Math.abs(edge - OUTLINE - 0.4);
    const line = Math.min(outline, ...card.shapes.map((s) => distToPath(s.line, x, y)));
    const shape = card.shapes.find((s) => inside(s.polygon, x, y));
    const dot = Math.min(Infinity, ...(shape?.dots.map(([a, b]) => Math.hypot(a - x, b - y)) ?? []));
    if (dot < DOT_R - 1) out[i] = WHITE;
    else if (dot < DOT_R + 1.5) out[i] = SKIP;
    else if (line < 0.9) out[i] = WHITE;
    else if (line < 2.8) out[i] = SKIP;
    else if (edge < OUTLINE) out[i] = FILL;
    else out[i] = shape?.filled ? FILL : BLACK;
  }
  return out;
}
export const EXPECTED = READINGS.map(expectedClasses);
export const START_EXPECTED = (() => {
  // Its border is black, and its badge is not needed for layering.
  const e = expectedClasses({ card: START_CARD, flipped: false, template: FRAME });
  return e.map((k) => (k === FILL ? BLACK : k));
})();

/** How white / filled / black the photo is at each grid point of a card, 0..255. */
export interface Sample {
  p: Uint8Array;
  /** 1 where the point is inside the photo and not under another card. */
  visible: Uint8Array;
}

export function sample(patch: Patch, { cx, cy, a, b, c, d }: Pose): Sample {
  const { w, h, p: judged } = patch;
  const p = new Uint8Array(CELLS * 3);
  const visible = new Uint8Array(CELLS);
  for (let i = 0, o = 0; i < CELLS; i++, o += 3) {
    const X = GRID_X[i];
    const Y = GRID_Y[i];
    // +0.5 so that truncating rounds to the nearest pixel.
    const x = cx + a * X + b * Y - patch.x0 + 0.5;
    const y = cy + c * X + d * Y - patch.y0 + 0.5;
    if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const from = ((y | 0) * w + (x | 0)) * 3;
    visible[i] = 1;
    p[o] = judged[from];
    p[o + 1] = judged[from + 1];
    p[o + 2] = judged[from + 2];
  }
  return { p, visible };
}

/** Marks what a card on top hides. */
export function hideUnder(s: Sample, pose: Pose, cover: Pose) {
  const { cx, cy, a, b, c, d } = cardToCard(pose, cover);
  const { visible } = s;
  for (let i = 0; i < CELLS; i++) {
    if (!visible[i]) continue;
    const X = GRID_X[i];
    const Y = GRID_Y[i];
    if (Math.abs(cx + a * X + b * Y) <= RIGHT && Math.abs(cy + c * X + d * Y) <= BOTTOM) visible[i] = 0;
  }
}

/**
 * Grid points sorted into groups that look alike in every reading: the border,
 * say, is the same on all cards. Adding up each group once and then scoring the
 * readings by group is several times faster than scoring them point by point.
 */
interface Groups {
  points: Uint16Array;
  /** The group of each entry of `points`. */
  groupOf: Uint16Array;
  count: number;
  /** Class each reading expects of each group, one reading after another. */
  classes: Uint8Array;
}

/** `stride` 3 is plenty for ranking (3 shares no factor with the grid's width). */
function groupPoints(stride: number): Groups {
  const ids = new Map<string, number>();
  const points: number[] = [];
  const groupOf: number[] = [];
  for (let i = 0; i < CELLS; i += stride) {
    const key = EXPECTED.map((e) => e[i]).join('');
    if (!ids.has(key)) ids.set(key, ids.size);
    points.push(i);
    groupOf.push(ids.get(key)!);
  }
  const keys = [...ids.keys()];
  return {
    points: Uint16Array.from(points),
    groupOf: Uint16Array.from(groupOf),
    count: keys.length,
    classes: Uint8Array.from(EXPECTED.flatMap((_, r) => keys.map((key) => Number(key[r])))),
  };
}
const EVERY_POINT = groupPoints(1);
const EVERY_THIRD = groupPoints(3);

const POINT_WEIGHT = Uint8Array.from({ length: CELLS }, (_, i) =>
  isBadge(gridX(i), gridY(i)) || isUprightCue(gridX(i), gridY(i)) ? BADGE_WEIGHT : 1,
);

/** Agreement of the visible points with each entry of READINGS, 0..1. */
export function gridScores({ p, visible }: Sample, quick = false): Float64Array {
  const { points, groupOf, count, classes } = quick ? EVERY_THIRD : EVERY_POINT;
  // Per group: support for each class, then the total weight.
  const sums = new Float64Array(count * 4);
  const total = points.length;
  for (let j = 0; j < total; j++) {
    const i = points[j];
    if (!visible[i]) continue;
    const w = POINT_WEIGHT[i];
    const g = groupOf[j] * 4;
    const o = i * 3;
    sums[g] += w * p[o];
    sums[g + 1] += w * p[o + 1];
    sums[g + 2] += w * p[o + 2];
    sums[g + 3] += w;
  }
  const scores = new Float64Array(READINGS.length);
  for (let r = 0, c = 0; r < scores.length; r++) {
    let sum = 0;
    let n = 0;
    for (let g = 0; g < sums.length; g += 4, c++) {
      const k = classes[c];
      if (k === NO_CLASS) continue;
      sum += sums[g + k];
      n += sums[g + 3];
    }
    scores[r] = n ? sum / (255 * n) : 0;
  }
  return scores;
}

export const gridIndex = (X: number, Y: number) =>
  Math.min(ROWS - 1, Math.max(0, Math.round((Y + HALF_H - 1) / STEP))) * COLS +
  Math.min(COLS - 1, Math.max(0, Math.round((X + HALF_W - 1) / STEP)));

const DOTS_OF = new Map<Reading, Point[]>(
  READINGS.map((r) => [
    r,
    r.card.shapes.flatMap((s) => s.dots.map(([x, y]) => [r.flipped ? -x : x, y] as const)),
  ]),
);
export const dotsOf = (r: Reading) => DOTS_OF.get(r)!;
/** How far a dot may sit from its expected place, in card units. */
export const DOT_SLACK = 7;
export const DOT_PENALTY = 0.02;

/**
 * Compares a reading with the dots already found in the photo. Each dot that
 * should be visible but is not, or is there without an explanation, counts
 * against it.
 */
export function dotErrors(reading: Reading, s: Sample, seen: readonly Point[]): number {
  let hits = 0;
  let missing = 0;
  for (const q of dotsOf(reading)) {
    if (seen.some((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) < DOT_SLACK)) hits++;
    else if (s.visible[gridIndex(q[0], q[1])]) missing++;
  }
  return missing + Math.max(0, seen.length - hits);
}
