import { CARDS } from '../board/cards.ts';
import type { Draft } from './draft.ts';

/** Each card exists once per color, so choose the best consistent set. */
export function assignReadings(drafts: Draft[]) {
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
function hungarian(cost: number[][]): number[] {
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
