import { DOT_R } from '../board/cards.ts';
import { flatten, type Board } from '../board/layout.ts';
import { median } from '../math.ts';
import type { TactaColor } from '../vision/colors.ts';
import type { Dot, RgbaImage } from '../vision/detectDots.ts';
import { resize } from '../vision/resize.ts';
import { assignReadings } from './assign.ts';
import { alignToDots, bestMatch, evaluate, matchOf, type Draft } from './draft.ts';
import { findBadges } from './findBadges.ts';
import { refine, STIFF } from './fit.ts';
import { calibrateColors, inkColor, type Classify } from './inkColor.ts';
import { findLayers, overlappingPairs, sortLayers } from './layers.ts';
import { findStart, locate } from './locate.ts';
import { poseScale, toPhoto, type Pose } from './pose.ts';
import { fitScale, type ScaleField } from './scale.ts';
import { FRAME, READINGS } from './templates.ts';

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

/** Below this a badge is not a card after all. */
const MIN_MATCH = 0.62;
/** Above this a card needs no further help. */
const GOOD_MATCH = 0.93;
const RETRY_MATCH = 0.9;
/** Below this the app asks the user to check the card. */
const UNSURE_MATCH = 0.8;
/** Pixels per card unit in the working copy. Results hold from 0.8 to 1.6. */
const WORKING_UNIT = 1.15;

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
): Steps<FoundCard[]> {
  if (photoDots.length === 0) return [];
  // More detail than this costs time without helping, so work on a small copy.
  const shrink = Math.min(1, (WORKING_UNIT * DOT_R) / median(photoDots.map((d) => d.r)));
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

/** Yields progress (0..1) and returns a result. */
type Steps<T> = Generator<number, T, void>;

function* recognizeAt(img: RgbaImage, dots: readonly Dot[]): Steps<FoundCard[]> {
  const { located, scaleAt } = yield* locateAll(img, dots);

  const classify = calibrateColors(dots);
  for (const d of located) Object.assign(d, inkColor(img, d, classify, dots));
  const start = findStart(located.filter((d) => d.ink < 0.6), scaleAt);
  const drafts = located.filter((d) => d.color && d.seed !== start?.seed && matchOf(d) >= MIN_MATCH);
  if (start) drafts.push(start);

  yield* settle(img, dots, drafts, scaleAt, classify);
  return drafts.map(toFoundCard);
}

/** Fits a card around every badge and measures the camera tilt from the good ones. */
function* locateAll(
  img: RgbaImage,
  dots: readonly Dot[],
): Steps<{ located: Draft[]; scaleAt: ScaleField }> {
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
  const matches = located.map(matchOf).sort((a, b) => b - a);
  const bar = Math.min(GOOD_MATCH, matches[Math.max(7, located.length >> 1)] ?? 0);
  const scaleAt = fitScale(
    located
      .filter((d) => matchOf(d) >= bar)
      .map((d) => ({ x: d.pose.cx, y: d.pose.cy, size: poseScale(d.pose) })),
    roughScale(img.width / 2, img.height / 2),
  );

  // Retry poor fits now that well-fitted cards have pinned the scale down.
  for (let i = 0; i < located.length; i++) {
    const d = located[i];
    if (matchOf(d) >= RETRY_MATCH) continue;
    const again = locate(d.seed, scaleAt.view(d.seed.x, d.seed.y), true);
    if (matchOf(again) > matchOf(d)) located[i] = again;
    yield 0.45 + (0.35 * (i + 1)) / located.length;
  }
  return { located, scaleAt };
}

/**
 * Works out layers and identities together, updating the drafts in place:
 * knowing what is covered sharpens the readings, which sharpens the layers.
 */
function* settle(
  img: RgbaImage,
  dots: readonly Dot[],
  drafts: Draft[],
  scaleAt: ScaleField,
  classify: Classify,
): Steps<void> {
  const pairs = overlappingPairs(drafts);
  for (const [pass, steps] of [[2, 1, 0.5], [0.5, 0.25]].entries()) {
    const above = findLayers(img, drafts, pairs, classify);
    for (const [i, d] of drafts.entries()) {
      if (!d.color) continue;
      yield 0.8 + 0.1 * (pass + i / drafts.length);
      reread(d, above[i].map((j) => drafts[j].pose), dots, scaleAt);
      d.color = inkColor(img, d, classify, dots).color ?? d.color;
    }
    assignReadings(drafts);
    for (const d of drafts) {
      // Fitting artwork the card does not really match would drag it off its spot.
      if (!d.color || matchOf(d) < bestMatch(d) - 0.02) continue;
      const view = scaleAt.view(d.pose.cx, d.pose.cy);
      const templates = [FRAME, READINGS[d.reading].template];
      d.pose = refine(d.seed.patch, templates, d.pose, { view, steps, affine: true, stiffness: STIFF }).pose;
    }
  }
  sortLayers(findLayers(img, drafts, pairs, classify), drafts);
}

/** Scores a card again without the parts hidden by the cards on top of it. */
function reread(d: Draft, covers: readonly Pose[], dots: readonly Dot[], scaleAt: ScaleField) {
  const { cx, cy, a, b, c, d: e } = d.pose;
  const own = dots.filter((q) => q.color === d.color);
  const judge = (pose: Pose) => evaluate(d.seed.patch, pose, covers, own);

  // With shapes covered, a card can also have been fitted upside down.
  const kept = judge(d.pose);
  const turned = judge({ cx, cy, a: -a, b: -b, c: -c, d: -e });
  Object.assign(d, turned.best > kept.best + 0.02 ? turned : kept);

  if (bestMatch(d) >= GOOD_MATCH) return;
  const moved = alignToDots(d, scaleAt.view(cx, cy), own, judge);
  if (moved && moved.best > bestMatch(d) + 0.01) Object.assign(d, moved);
}

function toFoundCard(d: Draft): FoundCard {
  const { card, flipped } = READINGS[d.reading];
  const match = matchOf(d);
  const rival = Math.max(0, ...d.scores.filter((_, i) => READINGS[i].card !== card));
  return {
    cardId: d.color ? card.id : 'start',
    color: d.color,
    flipped: d.color ? flipped : false,
    pose: d.pose,
    match,
    margin: match - rival,
    z: d.z,
  };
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
          unsure: c.color !== null && c.match < UNSURE_MATCH,
          x,
          y,
          angle: Math.atan2(ry - y - (dx - x), rx - x + (dy - y)),
        };
      }),
  };
}
