import type { Point } from '../board/cards.ts';
import type { TactaColor } from '../vision/colors.ts';
import type { Dot } from '../vision/detectDots.ts';
import type { Seed } from './findBadges.ts';
import { dotErrors, dotsOf, gridIndex, gridScores, hideUnder, sample, type Sample } from './grid.ts';
import type { Patch } from './pixels.ts';
import { lay, onCard, onTable, toCard, toPhoto, type Pose, type View } from './pose.ts';
import { READINGS } from './templates.ts';

/** A card while it is being worked out. */
export interface Draft {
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

const DOT_PENALTY = 0.02;

/** How well the card fits the reading chosen for it. */
export const matchOf = (d: Draft) => d.scores[d.reading];
/** How well it fits its favourite reading, which another card may have taken. */
export const bestMatch = (d: Draft) => Math.max(...d.scores);

interface Verdict {
  pose: Pose;
  sample: Sample;
  scores: Float64Array;
  best: number;
}

/** Scores every reading at a pose, leaving out what other cards hide. */
export function evaluate(
  patch: Patch,
  pose: Pose,
  covers: readonly Pose[],
  own: readonly Dot[],
): Verdict {
  const s = sample(patch, pose);
  for (const cover of covers) hideUnder(s, pose, cover);
  const seen = own
    .map((q) => toCard(pose, q.x, q.y))
    .filter((q) => onCard(q) && s.visible[gridIndex(q[0], q[1])]);
  const scores = gridScores(s).map((v, r) => v - DOT_PENALTY * dotErrors(READINGS[r], s, seen));
  return { pose, sample: s, scores, best: Math.max(...scores) };
}

/**
 * A card can settle one border's width off its true place. The dots are found
 * precisely, so try each small shift that puts an expected dot on a real one.
 */
export function alignToDots(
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
