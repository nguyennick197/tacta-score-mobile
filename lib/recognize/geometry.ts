import type { Point } from '../board/cards.ts';

export const inside = (poly: readonly Point[], x: number, y: number) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};

export const distToPath = (path: readonly Point[], x: number, y: number) => {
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
