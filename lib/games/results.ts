import type { Scores, TactaColor } from '../vision/colors.ts';

export interface Standing {
  color: TactaColor;
  points: number;
  /** Starts at 1. Equal points share a place, and the next place is skipped. */
  place: number;
}

/** Best score first. */
export function rank(colors: readonly TactaColor[], scores: Scores): Standing[] {
  const points = colors.map((c) => scores[c]);
  return colors
    .map((color) => ({
      color,
      points: scores[color],
      place: 1 + points.filter((p) => p > scores[color]).length,
    }))
    .sort((a, b) => a.place - b.place);
}

/** By the rulebook, tied players share the victory. */
export function headline(standings: readonly Standing[], nameOf: (color: TactaColor) => string): string {
  const winners = standings.filter((s) => s.place === 1).map((s) => nameOf(s.color));
  if (winners.length === 0) return 'No dots counted';
  if (winners.length === 1) return `${winners[0]} wins!`;
  return `${winners.slice(0, -1).join(', ')} and ${winners[winners.length - 1]} share the victory!`;
}
