import { median } from '../math.ts';
import { findBlobs } from './blobs.ts';
import { classifyHue, findBluePurpleSplit, hueOf, type TactaColor } from './colors.ts';

/**
 * Finds TACTA scoring dots: round white blobs entirely surrounded by one solid
 * card colour. That surround is what separates them from everything else that is
 * white on a card (outlines, digits, deck symbols and the starting card).
 *
 * Pure TypeScript with no platform imports, so the tests run the shipped code.
 */

export interface RgbaImage {
  width: number;
  height: number;
  /** RGBA, 8 bits per channel, row-major. */
  data: Uint8Array | Uint8ClampedArray;
}

export interface Dot {
  /** Centre and radius in pixels of the analysed image. */
  x: number;
  y: number;
  r: number;
  color: TactaColor;
  /** Measured hue in degrees. Absent on dots added by hand. */
  hue?: number;
  /** 0..1. Low values are worth a second look by the user. */
  confidence: number;
}

const LOW_CONFIDENCE = 0.7;
export const isUnsureDot = (dot: Dot) => dot.confidence < LOW_CONFIDENCE;

/** Removes the dot nearest to `dot` within `reach`, or adds `dot` if there is none. */
export function toggleDot(dots: readonly Dot[], dot: Dot, reach: number): Dot[] {
  let hit: Dot | null = null;
  let nearest = reach;
  for (const d of dots) {
    const dist = Math.hypot(d.x - dot.x, d.y - dot.y);
    if (dist <= nearest) {
      nearest = dist;
      hit = d;
    }
  }
  return hit ? dots.filter((d) => d !== hit) : [...dots, dot];
}

interface Candidate {
  x: number;
  y: number;
  r: number;
  hue: number;
  /** Share of the surrounding ring that is the card colour. */
  purity: number;
  /** Whiteness step from surround to dot, as a share of the dot's whiteness. */
  contrast: number;
  roundness: number;
}

/**
 * Whiteness = min(R, G, B). Several cut-offs are tried because a dot in shadow
 * can be darker than an outline under a lamp.
 */
const THRESHOLDS = [50, 70, 90, 110, 130, 150, 170, 190, 210, 230];
const RING_ANGLES = 24;
const RING_SCALES = [1.65, 1.95];
const COS = Array.from({ length: RING_ANGLES }, (_, i) => Math.cos((i * 2 * Math.PI) / RING_ANGLES));
const SIN = Array.from({ length: RING_ANGLES }, (_, i) => Math.sin((i * 2 * Math.PI) / RING_ANGLES));

const BADGE_REACH = 3.8;

const MIN_AREA = 9;
const MIN_PURITY = 0.8;
/** Relative to the dot's own whiteness, so dim photos behave like bright ones. */
const MIN_CONTRAST = 0.22;

function whiteness(img: RgbaImage): Uint8Array {
  const { data } = img;
  const n = img.width * img.height;
  const out = new Uint8Array(n);
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = data[p];
    const g = data[p + 1];
    const b = data[p + 2];
    out[i] = r < g ? (r < b ? r : b) : g < b ? g : b;
  }
  return out;
}

export function detectDots(img: RgbaImage): Dot[] {
  const white = whiteness(img);
  const all: Candidate[] = [];
  for (const t of THRESHOLDS) collectBlobs(img, white, t, all);
  const kept = filterBySize(dedupe(all));

  const split = findBluePurpleSplit(kept.map((c) => c.hue));
  const dots: Dot[] = [];
  for (const c of kept) {
    const color = classifyHue(c.hue, split);
    const confidence =
      Math.min(1, Math.max(0, (c.purity - 0.7) / 0.25)) *
      Math.min(1, c.contrast / 0.35) *
      Math.min(1, c.roundness / 0.85);
    dots.push({ x: c.x, y: c.y, r: c.r, color, hue: c.hue, confidence });
  }
  return dots;
}

/** Tests every blob of white pixels at one threshold. */
function collectBlobs(img: RgbaImage, white: Uint8Array, t: number, out: Candidate[]) {
  const { width, height } = img;
  const maxR = Math.max(width, height) / 40;
  for (const b of findBlobs(white, width, height, t, MIN_AREA, Math.PI * maxR * maxR)) {
    const a = b.area;
    const cx = b.sx / a;
    const cy = b.sy / a;
    // +1/12 accounts for the pixel's own extent.
    const vx = b.sxx / a - cx * cx + 1 / 12;
    const vy = b.syy / a - cy * cy + 1 / 12;
    const cxy = b.sxy / a - cx * cy;
    const det = vx * vy - cxy * cxy;
    if (det <= 0) continue;
    const mid = (vx + vy) / 2;
    const diff = Math.sqrt(Math.max(0, mid * mid - det));
    const axisRatio = Math.sqrt((mid - diff) / (mid + diff));
    // 1 for a filled ellipse, lower for digits, crosses and hollow shapes.
    const solidity = a / (4 * Math.PI * Math.sqrt(det));
    // A tilted camera squashes dots, so allow moderately elongated ellipses.
    if (axisRatio < 0.55 || solidity < 0.86) continue;

    const c = testRing(img, white, cx, cy, vx, vy, cxy, a, axisRatio * solidity);
    if (c) out.push(c);
  }
}

/** Accepts a blob only if one saturated colour fills the ring around it. */
function testRing(
  img: RgbaImage,
  white: Uint8Array,
  cx: number,
  cy: number,
  vx: number,
  vy: number,
  cxy: number,
  area: number,
  roundness: number,
): Candidate | null {
  const { width, height, data } = img;
  const r = Math.sqrt(area / Math.PI);

  // Cholesky factor maps the unit circle onto the blob's own ellipse, so the
  // ring stays the same distance from the edge in tilted photos.
  const l11 = 2 * Math.sqrt(vx);
  const l21 = (2 * cxy) / Math.sqrt(vx);
  const l22 = 2 * Math.sqrt(Math.max(0, vy - (cxy * cxy) / vx));

  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const total = RING_ANGLES * RING_SCALES.length;
  for (const scale of RING_SCALES) {
    // Keep clear of the blurred edge when dots are only a few pixels wide.
    const s = scale + 0.8 / r;
    for (let k = 0; k < RING_ANGLES; k++) {
      const x = Math.round(cx + s * l11 * COS[k]);
      const y = Math.round(cy + s * (l21 * COS[k] + l22 * SIN[k]));
      if (x < 0 || y < 0 || x >= width || y >= height) continue;
      const p = (y * width + x) * 4;
      rs.push(data[p]);
      gs.push(data[p + 1]);
      bs.push(data[p + 2]);
    }
  }
  if (rs.length < total * 0.6) return null;

  const mr = median(rs);
  const mg = median(gs);
  const mb = median(bs);
  const max = Math.max(mr, mg, mb);
  const min = Math.min(mr, mg, mb);
  const sat = max === 0 ? 0 : (max - min) / max;
  if (sat < 0.25) return null;
  const hue = hueOf(mr, mg, mb);
  // Wood is orange too, but far less saturated than the printed card.
  if (hue >= 12 && hue < 62 && sat < 0.72) return null;

  let same = 0;
  for (let i = 0; i < rs.length; i++) {
    const hi = Math.max(rs[i], gs[i], bs[i]);
    const lo = Math.min(rs[i], gs[i], bs[i]);
    if (hi - lo < (max - min) * 0.5 || hi < max * 0.55) continue;
    const d = Math.abs(hueOf(rs[i], gs[i], bs[i]) - hue);
    if (Math.min(d, 360 - d) <= 22) same++;
  }
  // Off-image samples count neither for nor against.
  const purity = same / rs.length;
  if (purity < MIN_PURITY) return null;

  // A dot is evenly white inside. Digits blur into blobs but keep dark gaps.
  const inside = [white[Math.round(cy) * width + Math.round(cx)]];
  for (let k = 0; k < RING_ANGLES; k += 3) {
    const x = Math.round(cx + 0.5 * l11 * COS[k]);
    const y = Math.round(cy + 0.5 * (l21 * COS[k] + l22 * SIN[k]));
    if (x >= 0 && y >= 0 && x < width && y < height) inside.push(white[y * width + x]);
  }
  const dotWhite = median(inside);
  const contrast = dotWhite - min;
  if (contrast < Math.max(18, dotWhite * MIN_CONTRAST)) return null;
  if (Math.min(...inside) < min + contrast * 0.55) return null;
  // Black card stock picks up a tint, so the surround must also be bright
  // relative to the dot. This rejects the deck symbols.
  if (max < dotWhite * 0.33) return null;

  // Out of focus, a digit can blur into a dot, but its badge has a white outline
  // close by in every direction. A real dot always has open colour on some side.
  let enclosed = 0;
  for (let k = 0; k < RING_ANGLES; k++) {
    for (let s = 1.65 + 0.8 / r; s <= BADGE_REACH; s += 0.2) {
      const x = Math.round(cx + s * l11 * COS[k]);
      const y = Math.round(cy + s * (l21 * COS[k] + l22 * SIN[k]));
      if (x < 0 || y < 0 || x >= width || y >= height) break;
      if (white[y * width + x] > min + contrast * 0.4) {
        enclosed++;
        break;
      }
    }
  }
  if (enclosed >= RING_ANGLES - 1) return null;

  return { x: cx, y: cy, r, hue, purity, contrast: contrast / dotWhite, roundness };
}

/** The same dot is found at several thresholds; keep its best version. */
function dedupe(cands: Candidate[]): Candidate[] {
  const quality = (c: Candidate) => c.purity * c.roundness + c.contrast / 10;
  const kept: Candidate[] = [];
  for (const c of [...cands].sort((a, b) => quality(b) - quality(a))) {
    if (!kept.some((k) => Math.hypot(k.x - c.x, k.y - c.y) < 1.5 * Math.max(k.r, c.r))) kept.push(c);
  }
  return kept;
}

/** Every printed dot is the same size, so outliers are not dots. */
function filterBySize(cands: Candidate[]): Candidate[] {
  if (cands.length < 4) return cands;
  const m = median(cands.map((c) => c.r));
  return cands.filter((c) => c.r > m * 0.55 && c.r < m * 1.7);
}
