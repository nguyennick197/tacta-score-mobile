/** Points per player, in the order of `players`. Null where nothing was entered. */
export type Round = readonly (number | null)[];

/** Any game, scored by typing in the points of each round. */
export interface PadGame {
  version: 2;
  type: 'pad';
  id: string;
  /** Milliseconds since 1970. */
  playedAt: number;
  /** What was played. May be empty. */
  title: string;
  /** Names as typed; an empty one is shown as "Player 1" and so on. */
  players: readonly string[];
  rounds: readonly Round[];
  lowestWins: boolean;
  /** Set by looking at the results, and cleared by changing a score. */
  finished: boolean;
}

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 12;
export const MAX_DIGITS = 6;

export const totals = ({ players, rounds }: PadGame): number[] =>
  players.map((_, i) => rounds.reduce((sum, round) => sum + (round[i] ?? 0), 0));

/** Replaces the round at `index`, or adds one when `index` is past the end. */
export const setRound = (rounds: readonly Round[], index: number, round: Round): Round[] => [
  ...rounds.slice(0, index),
  round,
  ...rounds.slice(index + 1),
];

export const removeRound = (rounds: readonly Round[], index: number): Round[] =>
  rounds.filter((_, i) => i !== index);

/** Typed digits as points: null when empty, undefined when not a whole number. */
export function parsePoints(digits: string, negative: boolean): number | null | undefined {
  const text = digits.trim();
  if (text === '') return null;
  if (!/^\d+$/.test(text) || text.length > MAX_DIGITS) return undefined;
  const points = Number(text);
  // Not -0, which would not survive saving.
  return negative && points > 0 ? -points : points;
}
