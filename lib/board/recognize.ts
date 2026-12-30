import { classifyHue, hueOf, type TactaColor } from '../vision/colors.ts';
import type { Dot, RgbaImage } from '../vision/detectDots.ts';
import { BADGE_X, BADGE_Y, BADGES } from './badges.ts';
import { flatten, type Board, type Tilt } from './layout.ts';
import { CARD_H, CARD_W, CARDS, DOT_R, OUTLINE, START_CARD, type CardDef, type Point } from './cards.ts';

/** Maps card units to photo pixels: x = a*X + b*Y + cx, y = c*X + d*Y + cy. */
export interface Pose {
  cx: number;
  cy: number;
  a: number;
  b: number;
  c: number;
  d: number;
}

export interface FoundCard {
  /** "start" for the white starting card. */
  cardId: string;
  /** Null for the starting card. */
  color: TactaColor | null;
  /** True when the card's back (the mirror image) is showing. */
  flipped: boolean;
  pose: Pose;
  /** Share of the card's visible artwork that agrees with the photo. */
  match: number;
  /** Lead over the best different reading. Small means doubtful. */
  margin: number;
  /** Stacking order: higher cards lie on top of lower ones. */
  z: number;
}

// ---------------------------------------------------------------------------
// Templates: sample points with the class each should have in the photo.

const WHITE = 0;
const FILL = 1;
const BLACK = 2;

interface Template {
  x: Float32Array;
  y: Float32Array;
  k: Uint8Array;
}

const HW = CARD_W / 2;
const HH = CARD_H / 2;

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
  const x = HW - inset;
  const y = HH - inset;
  return [[-x, -y], [x, -y], [x, y], [-x, y], [-x, -y]];
};

/** Parts every card shares; used to find the position before the identity. */
const FRAME = (() => {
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
const COARSE_FRAME = thin(FRAME, 3);

const inside = (poly: readonly Point[], x: number, y: number) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};

const distToPath = (path: readonly Point[], x: number, y: number) => {
  let best = Infinity;
  for (let i = 1; i < path.length; i++) {
    const [x0, y0] = path[i - 1];
    const dx = path[i][0] - x0;
    const dy = path[i][1] - y0;
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(x - x0 - t * dx, y - y0 - t * dy));
  }
  return best;
};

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
  for (let y = -HH + 9; y <= HH - 9; y += 8) {
    for (let x = -HW + 9; x <= HW - 9; x += 8) {
      if (Math.abs(x) < 15 && y > -17 && y < 22) continue;
      if (card.shapes.some((s) => distToPath(s.line, x, y) < 3)) continue;
      const shape = card.shapes.find((s) => inside(s.polygon, x, y));
      if (shape?.dots.some(([dx, dy]) => Math.hypot(dx - x, dy - y) < DOT_R + 2)) continue;
      p.add(m * x, y, shape?.filled ? FILL : BLACK);
    }
  }
  return p.done();
}

interface Reading {
  card: CardDef;
  flipped: boolean;
  template: Template;
}
const READINGS: Reading[] = CARDS.flatMap((card) =>
  [false, true].map((flipped) => ({ card, flipped, template: artwork(card, flipped) })),
);

// ---------------------------------------------------------------------------
// Scoring a template against the photo.

const ramp = (v: number, lo: number, hi: number) => (v <= lo ? 0 : v >= hi ? 1 : (v - lo) / (hi - lo));

/**
 * The surroundings of one badge with every pixel already judged: three bytes for
 * how white, filled and black it is. Fitting reads each pixel hundreds of times,
 * so this is what makes it affordable on a phone.
 */
interface Patch {
  x0: number;
  y0: number;
  w: number;
  h: number;
  p: Uint8Array;
}

/** `ref` is the local brightness of white. */
function judgePixels(img: RgbaImage, cx: number, cy: number, reach: number, ref: number): Patch {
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
      p[i + WHITE] = 255 * ramp(lo, 0.35, 0.7);
      p[i + FILL] = 255 * ramp(hi - lo, 0.12, 0.3) * (1 - ramp(lo, 0.55, 0.75));
      p[i + BLACK] = 255 * (1 - ramp(hi, 0.28, 0.45));
    }
  }
  return { x0, y0, w, h, p };
}

/** Mean agreement, 0..1. */
function agreement(patch: Patch, t: Template, pose: Pose): number {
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

/**
 * How the camera shows a small patch of table: maps table directions (in card
 * units) to photo pixels, as [xx, xy, yx, yy]. `unit` is its overall scale.
 */
interface View {
  m: readonly [number, number, number, number];
  unit: number;
}

/** The pose of an undistorted card lying at this angle on the table. */
function lay({ m }: View, cx: number, cy: number, angle: number): Pose {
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
function onTable({ m }: View, { a, b, c, d }: Pose): [number, number, number, number] {
  const det = m[0] * m[3] - m[1] * m[2];
  return [
    (m[3] * a - m[1] * c) / det,
    (m[3] * b - m[1] * d) / det,
    (m[0] * c - m[2] * a) / det,
    (m[0] * d - m[2] * b) / det,
  ];
}

/** Hill-climbs the pose; `affine` also allows the skew of a tilted camera. */
function refine(
  patch: Patch,
  ts: Template[],
  start: Pose,
  view: View,
  steps: number[],
  affine: boolean,
  /** Strength of the pull towards how a real card would look from this camera. */
  stiffness = 0.15,
): { pose: Pose; score: number } {
  const total = (p: Pose) => {
    let s = 0;
    for (const t of ts) s += agreement(patch, t, p);
    const [a, b, c, d] = onTable(view, p);
    const w = Math.hypot(a, c);
    const h = Math.hypot(b, d);
    const skew = (a * b + c * d) / (w * h);
    const strain = Math.abs(Math.log(w)) + Math.abs(Math.log(h)) + Math.abs(skew);
    return s / ts.length - stiffness * strain;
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

// ---------------------------------------------------------------------------
// Finding badges.

interface Seed {
  x: number;
  y: number;
  ref: number;
  patch: Patch;
}

/**
 * The numbered badge is an isolated bright patch on black card stock, and legal
 * play never covers it, so there is one per card however crowded the table is.
 */
function findBadges(img: RgbaImage, scaleAt: (x: number, y: number) => number): Seed[] {
  const { width, height, data } = img;
  const n = width * height;
  const hi = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) hi[i] = Math.max(data[p], data[p + 1], data[p + 2]);

  const seeds: Seed[] = [];
  const label = new Int32Array(n);
  const stack: number[] = [];
  for (const t of [160, 125, 95, 70]) {
    label.fill(0);
    for (let s = 0; s < n; s++) {
      if (label[s] || hi[s] < t) continue;
      let x0 = width;
      let x1 = 0;
      let y0 = height;
      let y1 = 0;
      let area = 0;
      let white = 0;
      stack.push(s);
      label[s] = 1;
      while (stack.length) {
        const i = stack.pop()!;
        const x = i % width;
        const y = (i / width) | 0;
        area++;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        const p = i * 4;
        const w = Math.min(data[p], data[p + 1], data[p + 2]);
        if (w > white) white = w;
        if (x > 0 && !label[i - 1] && hi[i - 1] >= t) (label[i - 1] = 1), stack.push(i - 1);
        if (x < width - 1 && !label[i + 1] && hi[i + 1] >= t) (label[i + 1] = 1), stack.push(i + 1);
        if (y > 0 && !label[i - width] && hi[i - width] >= t) (label[i - width] = 1), stack.push(i - width);
        if (y < height - 1 && !label[i + width] && hi[i + width] >= t)
          (label[i + width] = 1), stack.push(i + width);
      }
      const w = x1 - x0 + 1;
      const h = y1 - y0 + 1;
      const unit = scaleAt((x0 + x1) / 2, (y0 + y1) / 2);
      const minSide = 14 * unit;
      const maxSide = 34 * unit;
      if (w < minSide || h < minSide || w > maxSide || h > maxSide) continue;
      if (w > h * 1.7 || h > w * 1.7 || area < w * h * 0.25 || white < 60) continue;
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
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

// ---------------------------------------------------------------------------
// Identifying cards. Every reading is judged at the same grid of points, so the
// scores are directly comparable.

const STEP = 2;
const COLS = Math.floor((CARD_W - 2) / STEP) + 1;
const ROWS = Math.floor((CARD_H - 2) / STEP) + 1;
const GRID = COLS * ROWS;
const gridX = (i: number) => (i % COLS) * STEP - HW + 1;
const gridY = (i: number) => Math.floor(i / COLS) * STEP - HH + 1;
const SKIP = 3;
/** The badge is small but it alone names the card, so it counts for more. */
const BADGE_WEIGHT = 3;

const isBadge = (x: number, y: number) =>
  x >= BADGE_X && x < BADGE_X + 25 && y >= BADGE_Y && y < BADGE_Y + 27;
/** The deck symbol sits below the badge, with bare card above: it says which way is up. */
const SYMBOL_Y = 14.7;
const isUprightCue = (x: number, y: number) => Math.abs(x) < 6 && Math.abs(Math.abs(y) - 16) <= 3;

function expectedClasses({ card, flipped }: Reading): Uint8Array {
  const out = new Uint8Array(GRID);
  const badge = BADGES[card.id] as readonly string[] | undefined;
  for (let i = 0; i < GRID; i++) {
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
    const edge = Math.min(HW - Math.abs(x), HH - Math.abs(y));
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
const EXPECTED = READINGS.map(expectedClasses);
const START_EXPECTED = (() => {
  // Its border is black, and its badge is not needed for layering.
  const e = expectedClasses({ card: START_CARD, flipped: false, template: FRAME });
  return e.map((k) => (k === FILL ? BLACK : k));
})();
const START_ART: Template = (() => {
  const p = new Points();
  p.path(rect(OUTLINE + 0.4), 3, WHITE);
  for (const s of START_CARD.shapes) p.path(s.line, 3, WHITE);
  p.path(rect(1.9), 5, BLACK);
  p.path([[-13, -13], [13, -13], [13, 13], [-13, 13], [-13, -13]], 3, BLACK);
  p.path([[-8.5, -8.5], [8.5, -8.5], [8.5, 8.5], [-8.5, 8.5], [-8.5, -8.5]], 2, WHITE);
  return p.done();
})();

/** How white / filled / black the photo is at each grid point of a card. */
interface Sample {
  p: Float32Array;
  /** 1 where the point is inside the photo and not under another card. */
  visible: Uint8Array;
}

function sample(patch: Patch, pose: Pose): Sample {
  const p = new Float32Array(GRID * 3);
  const visible = new Uint8Array(GRID);
  for (let i = 0; i < GRID; i++) {
    const X = gridX(i);
    const Y = gridY(i);
    const x = Math.round(pose.cx + pose.a * X + pose.b * Y) - patch.x0;
    const y = Math.round(pose.cy + pose.c * X + pose.d * Y) - patch.y0;
    if (x < 0 || y < 0 || x >= patch.w || y >= patch.h) continue;
    const o = (y * patch.w + x) * 3;
    visible[i] = 1;
    p[i * 3] = patch.p[o] / 255;
    p[i * 3 + 1] = patch.p[o + 1] / 255;
    p[i * 3 + 2] = patch.p[o + 2] / 255;
  }
  return { p, visible };
}

const GRID_WEIGHT = Float32Array.from({ length: GRID }, (_, i) =>
  isBadge(gridX(i), gridY(i)) || isUprightCue(gridX(i), gridY(i)) ? BADGE_WEIGHT : 1,
);

/** `stride` 3 is plenty for ranking (3 shares no factor with the grid's width). */
function gridScore(s: Sample, expected: Uint8Array, stride = 1): number {
  let sum = 0;
  let n = 0;
  for (let i = 0; i < GRID; i += stride) {
    const k = expected[i];
    if (k === SKIP || !s.visible[i]) continue;
    const w = GRID_WEIGHT[i];
    sum += w * s.p[i * 3 + k];
    n += w;
  }
  return n ? sum / n : 0;
}

const gridIndex = ([X, Y]: Point) =>
  Math.min(ROWS - 1, Math.max(0, Math.round((Y + HH - 1) / STEP))) * COLS +
  Math.min(COLS - 1, Math.max(0, Math.round((X + HW - 1) / STEP)));

const DOTS_OF = new Map<Reading, Point[]>(
  READINGS.map((r) => [
    r,
    r.card.shapes.flatMap((s) => s.dots.map(([x, y]) => [r.flipped ? -x : x, y] as const)),
  ]),
);
const dotsOf = (r: Reading) => DOTS_OF.get(r)!;
/** How far a dot may sit from its expected place, in card units. */
const DOT_SLACK = 7;
const DOT_PENALTY = 0.02;

/**
 * Compares a reading with the dots already found in the photo. Each dot that
 * should be visible but is not, or is there without an explanation, counts
 * against it.
 */
function dotErrors(reading: Reading, s: Sample, seen: readonly Point[]): number {
  let hits = 0;
  let missing = 0;
  for (const q of dotsOf(reading)) {
    if (seen.some((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) < DOT_SLACK)) hits++;
    else if (s.visible[gridIndex(q)]) missing++;
  }
  return missing + Math.max(0, seen.length - hits);
}

interface Verdict {
  pose: Pose;
  sample: Sample;
  scores: Float64Array;
  best: number;
}

/** Scores every reading at a pose, leaving out what other cards hide. */
function evaluate(
  patch: Patch,
  pose: Pose,
  covers: readonly Pose[],
  own: readonly Dot[],
): Verdict {
  const s = sample(patch, pose);
  for (const cover of covers) hideUnder(s, pose, cover);
  const seen = own
    .map((q) => toCard(pose, q.x, q.y))
    .filter((q) => onCard(q) && s.visible[gridIndex(q)]);
  const scores = Float64Array.from(
    EXPECTED,
    (x, k) => gridScore(s, x) - DOT_PENALTY * dotErrors(READINGS[k], s, seen),
  );
  return { pose, sample: s, scores, best: Math.max(...scores) };
}

/**
 * A card can settle one border's width off its true place. The dots are found
 * precisely, so try each small shift that puts an expected dot on a real one.
 */
function alignToDots(
  d: Draft,
  view: View,
  own: readonly Dot[],
  judge: (pose: Pose) => Verdict,
): Verdict | null {
  const [a, b, c, e] = onTable(view, d.pose);
  const base = lay(view, d.pose.cx, d.pose.cy, Math.atan2(c - b, a + e));
  const near = own.map((q) => toCard(base, q.x, q.y));
  const shifts = new Map<string, Point>([['0,0', [0, 0]]]);
  const top = [...d.scores.keys()].sort((x, y) => d.scores[y] - d.scores[x]).slice(0, 12);
  for (const r of top) {
    for (const q of dotsOf(READINGS[r])) {
      for (const p of near) {
        const shift: Point = [p[0] - q[0], p[1] - q[1]];
        if (Math.hypot(...shift) > 14) continue;
        shifts.set(`${Math.round(shift[0] / 2)},${Math.round(shift[1] / 2)}`, shift);
      }
    }
  }
  let best: Verdict | null = null;
  for (const [X, Y] of shifts.values()) {
    const [x, y] = toPhoto(base, X, Y);
    const v = judge({ ...base, cx: x, cy: y });
    if (!best || v.best > best.best) best = v;
  }
  return best;
}

interface Draft {
  seed: Seed;
  pose: Pose;
  sample: Sample;
  /** One score per entry of READINGS. */
  scores: Float64Array;
  reading: number;
  color: TactaColor | null;
  /** Share of the badge that is coloured ink. */
  ink: number;
  z: number;
}

const MIN_MATCH = 0.62;
const GOOD_MATCH = 0.93;
const RETRY_MATCH = 0.9;
/** Lower, because other cards usually hide most of the starting card. */
const MIN_START = 0.52;

/** Finds every card in the photo with its identity, side, position and layer. */
export function recognizeCards(img: RgbaImage, dots: readonly Dot[]): FoundCard[] {
  const steps = recognizeInSteps(img, dots);
  for (;;) {
    const { done, value } = steps.next();
    if (done) return value;
  }
}

/** The same, yielding progress (0..1) so an app can stay responsive. */
export function* recognizeInSteps(
  photo: RgbaImage,
  photoDots: readonly Dot[],
): Generator<number, FoundCard[], void> {
  if (photoDots.length === 0) return [];
  const radii = photoDots.map((d) => d.r).sort((a, b) => a - b);
  // More detail than this costs time without helping, so work on a small copy.
  const shrink = Math.min(1, (WORKING_UNIT * DOT_R) / radii[radii.length >> 1]);
  const img = shrink < 0.9 ? resize(photo, shrink) : photo;
  const f = img.width / photo.width;
  const toWork = (v: number) => (v + 0.5) * f - 0.5;
  const dots = photoDots.map((d) => ({ ...d, x: toWork(d.x), y: toWork(d.y), r: d.r * f }));
  const cards = yield* recognizeAt(img, dots);
  return cards.map((c) => ({
    ...c,
    pose: {
      cx: (c.pose.cx + 0.5) / f - 0.5,
      cy: (c.pose.cy + 0.5) / f - 0.5,
      a: c.pose.a / f,
      b: c.pose.b / f,
      c: c.pose.c / f,
      d: c.pose.d / f,
    },
  }));
}

/** Pixels per card unit (1% of a card's width) that recognition works at. */
/** Pixels per card unit in the working copy. Results hold from 0.8 to 1.6. */
const WORKING_UNIT = 1.15;

/**
 * Averages exact areas: source pixels on a boundary count towards both sides.
 * Giving them to one side only would make straight card edges wobble.
 */
function resize(img: RgbaImage, factor: number): RgbaImage {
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

function* recognizeAt(
  img: RgbaImage,
  dots: readonly Dot[],
): Generator<number, FoundCard[], void> {
  // Dots are all one size, so they reveal how the scale varies with camera tilt.
  const roughScale = fitScale(dots.map((d) => ({ x: d.x, y: d.y, size: d.r / DOT_R })), 1);
  const seeds = findBadges(img, roughScale);
  yield 0.1;
  const located: Draft[] = [];
  for (const seed of seeds) {
    located.push(locate(seed, roughScale.view(seed.x, seed.y)));
    yield 0.1 + (0.35 * located.length) / seeds.length;
  }
  // The better half, however good that is: a fixed bar can leave too few cards
  // to tell the tilt, and outliers are dropped by the fit.
  const matches = located.map((d) => d.scores[d.reading]).sort((a, b) => b - a);
  const bar = Math.min(GOOD_MATCH, matches[Math.max(7, located.length >> 1)] ?? 0);
  const scaleAt = fitScale(
    located
      .filter((d) => d.scores[d.reading] >= bar)
      .map((d) => ({ x: d.pose.cx, y: d.pose.cy, size: poseScale(d.pose) })),
    roughScale(img.width / 2, img.height / 2),
  );
  // Retry poor fits now that well-fitted cards have pinned the scale down.
  for (let i = 0; i < located.length; i++) {
    const d = located[i];
    if (d.scores[d.reading] >= RETRY_MATCH) continue;
    const again = locate(d.seed, scaleAt.view(d.seed.x, d.seed.y), true);
    if (again.scores[again.reading] > d.scores[d.reading]) located[i] = again;
    yield 0.45 + (0.35 * (i + 1)) / located.length;
  }

  const classify = calibrateColors(dots);
  for (const d of located) Object.assign(d, inkColor(img, d, classify, dots));
  const start = findStart(located.filter((d) => d.ink < 0.6), scaleAt);
  const drafts = located.filter(
    (d) => d.color && d.seed !== start?.seed && d.scores[d.reading] >= MIN_MATCH,
  );
  if (start) drafts.push(start);

  const pairs = overlappingPairs(drafts);
  // Knowing what is covered sharpens the readings, which sharpens the layers.
  for (let pass = 0; pass < 2; pass++) {
    const above = findLayers(img, drafts, pairs, classify);
    for (const [i, d] of drafts.entries()) {
      if (!d.color) continue;
      yield 0.8 + 0.1 * (pass + i / drafts.length);
      // With shapes covered, a card can also have been fitted upside down.
      const { cx, cy, a, b, c, d: e } = d.pose;
      const covers = above[i].map((j) => drafts[j].pose);
      const own = dots.filter((q) => q.color === d.color);
      const judge = (pose: Pose) => evaluate(d.seed.patch, pose, covers, own);
      const kept = judge(d.pose);
      const turned = judge({ cx, cy, a: -a, b: -b, c: -c, d: -e });
      Object.assign(d, turned.best > kept.best + 0.02 ? turned : kept);
      if (Math.max(...d.scores) < GOOD_MATCH) {
        const moved = alignToDots(d, scaleAt.view(cx, cy), own, judge);
        if (moved && moved.best > Math.max(...d.scores) + 0.01) Object.assign(d, moved);
      }
      d.color = inkColor(img, d, classify, dots).color ?? d.color;
    }
    assignReadings(drafts);
    for (const d of drafts) {
      // Fitting artwork the card does not really match would drag it off its spot.
      if (!d.color || d.scores[d.reading] < Math.max(...d.scores) - 0.02) continue;
      const t = READINGS[d.reading].template;
      d.pose = refine(d.seed.patch, [FRAME, t], d.pose, scaleAt.view(d.pose.cx, d.pose.cy), pass ? [0.5, 0.25] : [2, 1, 0.5], true, 0.4).pose;
    }
  }
  sortLayers(findLayers(img, drafts, pairs, classify), drafts);

  return drafts.map((d) => {
    const { card, flipped } = READINGS[d.reading];
    let rival = 0;
    READINGS.forEach((r, i) => {
      if (r.card !== card) rival = Math.max(rival, d.scores[i]);
    });
    return {
      cardId: d.color ? card.id : 'start',
      color: d.color,
      flipped: d.color ? flipped : false,
      pose: d.pose,
      match: d.scores[d.reading],
      margin: d.scores[d.reading] - rival,
      z: d.z,
    };
  });
}

export const poseScale = (p: Pose) => Math.sqrt(Math.abs(p.a * p.d - p.b * p.c));

interface ScaleField {
  (x: number, y: number): number;
  view(x: number, y: number): View;
  tilt: Tilt;
}

/** Card size as a smooth function of position: log(size) is a plane. */
function fitScale(
  seen: readonly { x: number; y: number; size: number }[],
  fallback: number,
): ScaleField {
  const sizes = seen.map((d) => d.size).sort((a, b) => a - b);
  const mid = sizes[sizes.length >> 1] ?? fallback;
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
    const spread = pts.map(off).sort((a, b) => a - b)[n >> 1];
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

function locate(seed: Seed, view: View, thorough = false): Draft {
  // By the thorough pass the size is known, so hold the fit to it.
  const stiffness = thorough ? 0.4 : 0.15;
  // Position first, using only what all cards share: try every angle roughly,
  // then spend effort on the few that look promising.
  const rough: { pose: Pose; score: number }[] = [];
  for (let k = 0; k < 60; k++) {
    const pose = lay(view, seed.x, seed.y, (k * Math.PI) / 30);
    rough.push({ pose, score: agreement(seed.patch, COARSE_FRAME, pose) });
  }
  rough.sort((p, q) => q.score - p.score);
  const poses = rough
    .slice(0, thorough ? 60 : 12)
    .map((p) => refine(seed.patch, [thorough ? FRAME : COARSE_FRAME], p.pose, view, [4, 2], false, stiffness))
    .sort((p, q) => q.score - p.score);

  let best: Draft | null = null;
  const consider = (pose: Pose) => {
    const s = sample(seed.patch, pose);
    const scores = Float64Array.from(EXPECTED, (e) => gridScore(s, e, 3));
    let reading = 0;
    for (let r = 1; r < scores.length; r++) if (scores[r] > scores[reading]) reading = r;
    const draft: Draft = { seed, pose, sample: s, scores, reading, color: null, ink: 0, z: 0 };
    if (!best || scores[reading] > best.scores[best.reading]) best = draft;
    return draft;
  };
  const tried: Pose[] = [];
  for (const { pose } of poses) {
    // Several starts converge on the same place; fit each place once.
    const { unit } = view;
    if (tried.some((q) => (q.a * pose.a + q.c * pose.c) / (unit * unit) > 0.95)) continue;
    tried.push(pose);
    if (tried.length > (thorough ? 6 : 3)) break;
    consider(refine(seed.patch, [FRAME], pose, view, [2, 1, 0.5], true, stiffness).pose);
  }
  for (let i = 0; i < (thorough ? 4 : 2); i++) {
    const { pose, scores } = best!;
    const r = [...scores.keys()].sort((x, y) => scores[y] - scores[x])[i];
    consider(refine(seed.patch, [FRAME, READINGS[r].template], pose, view, thorough ? [2, 1, 0.5] : [1, 0.5], true, stiffness).pose);
  }
  return best!;
}

type Classify = (hue: number) => TactaColor;

/**
 * Names a hue by the closest colour measured around this photo's own dots, so
 * tinted light shifts the yardstick along with the cards.
 */
function calibrateColors(dots: readonly Dot[]): Classify {
  const known: { color: TactaColor; hue: number }[] = [];
  for (const color of new Set(dots.map((d) => d.color))) {
    // Red straddles 0 degrees, so take the median half a turn away.
    const h = dots.flatMap((d) => (d.color === color && d.hue !== undefined ? [(d.hue + 180) % 360] : []));
    if (h.length) known.push({ color, hue: (h.sort((a, b) => a - b)[h.length >> 1] + 180) % 360 });
  }
  const table = Array.from({ length: 361 }, (_, hue) => {
    let best = classifyHue(hue % 360);
    let nearest = 35;
    for (const k of known) {
      const gap = Math.abs(k.hue - hue);
      const dist = Math.min(gap, 360 - gap);
      // Colours without any visible dot still need a fair share of the range.
      if (dist < nearest && (dist < 14 || known.some((q) => q.color === classifyHue(hue % 360)))) {
        nearest = dist;
        best = k.color;
      }
    }
    return best;
  });
  return (hue) => table[Math.round(hue)];
}

/**
 * Colour from the badge, which stays visible, plus the border and filled shapes.
 * Null means there is no ink at all, as on the starting card.
 */
function inkColor(
  img: RgbaImage,
  d: Draft,
  classify: Classify,
  dots: readonly Dot[],
): { color: TactaColor | null; ink: number } {
  const { pose: p, seed } = d;
  const votes = new Map<TactaColor, number>();
  let badgeInk = 0;
  const add = (X: number, Y: number, weight: number) => {
    const x = Math.round(p.cx + p.a * X + p.b * Y);
    const y = Math.round(p.cy + p.c * X + p.d * Y);
    if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
    const o = (y * img.width + x) * 4;
    const [r, g, b] = [img.data[o], img.data[o + 1], img.data[o + 2]];
    const lo = Math.min(r, g, b) / seed.ref;
    const hi = Math.max(r, g, b) / seed.ref;
    // The blur between white lines and black card is faintly blue. It is far
    // less saturated than ink, so it gets no vote.
    const hue = hueOf(r, g, b);
    const minSaturation = hue > 180 && hue < 260 ? 0.3 : 0.2;
    if (lo > 0.6 || hi - lo < 0.12 || (hi - lo) / hi < minSaturation) return;
    if (weight > 1) badgeInk++;
    const color = classify(hue);
    votes.set(color, (votes.get(color) ?? 0) + weight);
  };
  for (let Y = -8; Y <= 8; Y++) for (let X = -8; X <= 8; X++) add(X, Y, 3);
  const ink = badgeInk / (17 * 17);
  if (ink < 0.08) return { color: null, ink };
  // A dot where this card should have one shows its color very reliably.
  for (const dot of dots) {
    const at = toCard(p, dot.x, dot.y);
    if (!onCard(at) || !d.sample.visible[gridIndex(at)]) continue;
    if (dotsOf(READINGS[d.reading]).some((q) => Math.hypot(q[0] - at[0], q[1] - at[1]) < DOT_SLACK))
      votes.set(dot.color, (votes.get(dot.color) ?? 0) + 300);
  }
  const e = EXPECTED[d.reading];
  for (let i = 0; i < GRID; i++) if (e[i] === FILL && d.sample.visible[i] && !isBadge(gridX(i), gridY(i))) add(gridX(i), gridY(i), 1);
  return { color: [...votes].sort((x, y) => y[1] - x[1])[0]?.[0] ?? null, ink };
}

function findStart(
  drafts: Draft[],
  scaleAt: ScaleField,
): Draft | null {
  let best: Draft | null = null;
  let score = MIN_START;
  for (const d of drafts) {
    const view = scaleAt.view(d.seed.x, d.seed.y);
    for (let k = 0; k < 18; k++) {
      const pose = lay(view, d.seed.x, d.seed.y, (k * Math.PI) / 18);
      const r = refine(d.seed.patch, [START_ART], pose, view, [4, 2, 1], false);
      if (r.score > score) {
        score = r.score;
        best = { ...d, pose: r.pose, color: null };
      }
    }
  }
  return best;
}

// ---------------------------------------------------------------------------
// Layers.

const toCard = (p: Pose, x: number, y: number): Point => {
  const det = p.a * p.d - p.b * p.c;
  const dx = x - p.cx;
  const dy = y - p.cy;
  return [(p.d * dx - p.b * dy) / det, (p.a * dy - p.c * dx) / det];
};
const toPhoto = (p: Pose, X: number, Y: number): Point => [
  p.cx + p.a * X + p.b * Y,
  p.cy + p.c * X + p.d * Y,
];
const onCard = ([X, Y]: Point) => Math.abs(X) <= HW && Math.abs(Y) <= HH;

function overlappingPairs(drafts: Draft[]): [number, number][] {
  const pairs: [number, number][] = [];
  for (let i = 0; i < drafts.length; i++) {
    for (let j = i + 1; j < drafts.length; j++) {
      const p = drafts[i].pose;
      const q = drafts[j].pose;
      const reach = Math.hypot(HW, HH) * (Math.hypot(p.a, p.c) + Math.hypot(q.a, q.c));
      if (Math.hypot(p.cx - q.cx, p.cy - q.cy) < reach) pairs.push([i, j]);
    }
  }
  return pairs;
}

/** above[i] lists the cards lying on top of card i. */
function findLayers(img: RgbaImage, drafts: Draft[], pairs: [number, number][], classify: Classify): number[][] {
  const calls: { top: number; under: number; lead: number }[] = [];
  const expectedAt = (d: Draft, i: number) =>
    d.color ? EXPECTED[d.reading][i] : START_EXPECTED[i];
  /** Support at one photo position for a card that expects class `k` there. */
  const support = (d: Draft, k: number, x: number, y: number) => {
    const o = (y * img.width + x) * 4;
    const [r, g, b] = [img.data[o], img.data[o + 1], img.data[o + 2]];
    const hi = Math.max(r, g, b) / d.seed.ref;
    const lo = Math.min(r, g, b) / d.seed.ref;
    if (k === WHITE) return ramp(lo, 0.35, 0.7);
    if (k === BLACK) return 1 - ramp(hi, 0.28, 0.45);
    const ink = ramp(hi - lo, 0.12, 0.3) * (1 - ramp(lo, 0.55, 0.75));
    return classify(hueOf(r, g, b)) === d.color ? ink : 0;
  };
  for (const [i, j] of pairs) {
    const a = drafts[i];
    const b = drafts[j];
    let shared = 0;
    let lead = 0;
    // Judge only where the two cards would look different.
    for (let g = 0; g < GRID; g++) {
      const [px, py] = toPhoto(a.pose, gridX(g), gridY(g));
      const x = Math.round(px);
      const y = Math.round(py);
      if (x < 0 || y < 0 || x >= img.width || y >= img.height) continue;
      const q = toCard(b.pose, px, py);
      if (!onCard(q)) continue;
      shared++;
      const ka = expectedAt(a, g);
      const kb = expectedAt(b, gridIndex(q));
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

function hideUnder(s: Sample, pose: Pose, cover: Pose) {
  for (let i = 0; i < GRID; i++) {
    if (!s.visible[i]) continue;
    const [x, y] = toPhoto(pose, gridX(i), gridY(i));
    if (onCard(toCard(cover, x, y))) s.visible[i] = 0;
  }
}

function sortLayers(above: number[][], drafts: Draft[]) {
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

// ---------------------------------------------------------------------------
// Each card exists once per color, so choose the best consistent set.

function assignReadings(drafts: Draft[]) {
  const best = (d: Draft, card: number) =>
    d.scores[card * 2] >= d.scores[card * 2 + 1] ? card * 2 : card * 2 + 1;
  for (const color of new Set(drafts.map((d) => d.color))) {
    if (!color) continue;
    const group = drafts.filter((d) => d.color === color);
    // Spare columns let extra cards fall back to a duplicate of their best.
    const cols = Math.max(CARDS.length, group.length);
    const cost = group.map((d) =>
      Array.from({ length: cols }, (_, c) => (c < CARDS.length ? 1 - d.scores[best(d, c)] : 1)),
    );
    hungarian(cost).forEach((c, i) => {
      if (c < CARDS.length) group[i].reading = best(group[i], c);
    });
  }
}

/** Minimum-cost assignment of rows to columns (rows <= columns). */
export function hungarian(cost: number[][]): number[] {
  const n = cost.length;
  const m = cost[0]?.length ?? 0;
  const u = new Array<number>(n + 1).fill(0);
  const v = new Array<number>(m + 1).fill(0);
  const match = new Array<number>(m + 1).fill(0);
  const way = new Array<number>(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    match[0] = i;
    let j0 = 0;
    const min = new Array<number>(m + 1).fill(Infinity);
    const used = new Array<boolean>(m + 1).fill(false);
    do {
      used[j0] = true;
      const i0 = match[j0];
      let delta = Infinity;
      let j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (used[j]) continue;
        const cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
        if (cur < min[j]) {
          min[j] = cur;
          way[j] = j0;
        }
        if (min[j] < delta) {
          delta = min[j];
          j1 = j;
        }
      }
      for (let j = 0; j <= m; j++) {
        if (used[j]) {
          u[match[j]] += delta;
          v[j] -= delta;
        } else min[j] -= delta;
      }
      j0 = j1;
    } while (match[j0] !== 0);
    do {
      const j1 = way[j0];
      match[j0] = match[j1];
      j0 = j1;
    } while (j0);
  }
  const out = new Array<number>(n).fill(0);
  for (let j = 1; j <= m; j++) if (match[j]) out[match[j] - 1] = j - 1;
  return out;
}

/** Lays the found cards out on a flat table, bottom card first. */
export function toBoardLayout(found: readonly FoundCard[]): Board {
  const scaleAt = fitScale(
    found.map((c) => ({ x: c.pose.cx, y: c.pose.cy, size: poseScale(c.pose) })),
    1,
  );
  const { tilt } = scaleAt;
  return {
    unit: scaleAt(tilt.cx, tilt.cy),
    tilt,
    cards: [...found]
      .sort((a, b) => a.z - b.z)
      .map((c, i) => {
        const [x, y] = flatten(tilt, c.pose.cx, c.pose.cy);
        // Average the directions of both card axes, which cancels skew.
        const [rx, ry] = flatten(tilt, ...toPhoto(c.pose, 20, 0));
        const [dx, dy] = flatten(tilt, ...toPhoto(c.pose, 0, 20));
        return {
          key: `photo-${i}`,
          cardId: c.cardId,
          color: c.color,
          flipped: c.flipped,
          unsure: c.color !== null && c.match < 0.8,
          x,
          y,
          angle: Math.atan2(ry - y - (dx - x), rx - x + (dy - y)),
        };
      }),
  };
}
