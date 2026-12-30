import type { Seed } from './findBadges.ts';
import type { Draft } from './draft.ts';
import { agreement, LOOSE, refine, STIFF, type Fit } from './fit.ts';
import { gridScores, sample } from './grid.ts';
import { lay, type Pose, type View } from './pose.ts';
import type { ScaleField } from './scale.ts';
import { COARSE_FRAME, FRAME, READINGS, START_ART } from './templates.ts';

/** Lower, because other cards usually hide most of the starting card. */
const MIN_START = 0.52;
/** Rough positions worth fitting properly; the right one ranks near the top. */
const START_TRIES = 40;

/** Fits one card around its badge. `thorough` tries more starts, for difficult ones. */
export function locate(seed: Seed, view: View, thorough = false): Draft {
  // By the thorough pass the size is known, so hold the fit to it.
  const stiffness = thorough ? STIFF : LOOSE;
  // Position first, using only what all cards share: try every angle roughly,
  // then spend effort on the few that look promising.
  const rough: Fit[] = [];
  for (let k = 0; k < 60; k++) {
    const pose = lay(view, seed.x, seed.y, (k * Math.PI) / 30);
    rough.push({ pose, score: agreement(seed.patch, COARSE_FRAME, pose) });
  }
  rough.sort((p, q) => q.score - p.score);
  const poses = rough
    .slice(0, thorough ? 60 : 12)
    .map((p) =>
      refine(seed.patch, [thorough ? FRAME : COARSE_FRAME], p.pose, { view, steps: [4, 2], stiffness }),
    )
    .sort((p, q) => q.score - p.score);

  let best: Draft | null = null;
  const consider = (pose: Pose) => {
    const s = sample(seed.patch, pose);
    const scores = gridScores(s, true);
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
    consider(refine(seed.patch, [FRAME], pose, { view, steps: [2, 1, 0.5], affine: true, stiffness }).pose);
  }
  for (let i = 0; i < (thorough ? 4 : 2); i++) {
    const { pose, scores } = best!;
    const r = [...scores.keys()].sort((x, y) => scores[y] - scores[x])[i];
    const steps = thorough ? [2, 1, 0.5] : [1, 0.5];
    const templates = [FRAME, READINGS[r].template];
    consider(refine(seed.patch, templates, pose, { view, steps, affine: true, stiffness }).pose);
  }
  return best!;
}

/** The starting card, if one of these is convincing enough. */
export function findStart(drafts: readonly Draft[], scaleAt: ScaleField): Draft | null {
  const starts = drafts.flatMap((draft) => {
    const { x, y, patch } = draft.seed;
    const view = scaleAt.view(x, y);
    return Array.from({ length: 18 }, (_, k) => {
      const pose = lay(view, x, y, (k * Math.PI) / 18);
      return { draft, view, pose, score: agreement(patch, START_ART, pose) };
    });
  });
  let best: Draft | null = null;
  let score = MIN_START;
  for (const { draft, view, pose } of starts.sort((p, q) => q.score - p.score).slice(0, START_TRIES)) {
    const fit = refine(draft.seed.patch, [START_ART], pose, { view, steps: [4, 2, 1] });
    if (fit.score <= score) continue;
    score = fit.score;
    best = { ...draft, pose: fit.pose, color: null };
  }
  return best;
}
