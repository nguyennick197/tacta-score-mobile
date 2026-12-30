import { TACTA_COLORS, type TactaColor } from '../vision/colors.ts';
import { totals, type PadGame } from './pad.ts';
import { headline, rank, type Standing } from './results.ts';
import { colorsInPlay, finalScores, type TactaGame } from './tacta.ts';

/** One scored game, as saved on the device. `type` says how it was scored. */
export type Game = TactaGame | PadGame;

export interface ResultRow extends Standing {
  /** The name as typed, possibly empty. */
  typed: string;
  /** Stands in for an empty name. */
  fallback: string;
  color: TactaColor | null;
}

const capitalize = (word: string) => word[0].toUpperCase() + word.slice(1);

export const displayName = ({ typed, fallback }: Pick<ResultRow, 'typed' | 'fallback'>): string =>
  typed.trim() || fallback;

/** Everyone who played, best first. */
function rowsOf(game: Game): ResultRow[] {
  if (game.type === 'tacta') {
    const scores = finalScores(game);
    return rank(colorsInPlay(game).map((key) => ({ key, points: scores[key] }))).map((s) => ({
      ...s,
      typed: game.players[s.key] ?? '',
      fallback: capitalize(s.key),
      color: s.key,
    }));
  }
  const entries = totals(game).map((points, i) => ({ key: String(i), points }));
  return rank(entries, game.lowestWins).map((s) => ({
    ...s,
    typed: game.players[Number(s.key)],
    fallback: `Player ${Number(s.key) + 1}`,
    color: null,
  }));
}

export function resultOf(game: Game): { headline: string; rows: ResultRow[] } {
  const rows = rowsOf(game);
  if (game.type === 'pad' && game.rounds.length === 0) return { headline: 'No scores yet', rows };
  if (rows.length === 0) return { headline: 'No dots counted', rows };
  const leaders = rows.filter((r) => r.place === 1).map(displayName);
  return { headline: headline(leaders, game.type === 'tacta' || game.finished), rows };
}

/** `key` is that of the player's result row. */
export function renamePlayer(game: Game, key: string, name: string): Game {
  if (game.type === 'pad')
    return { ...game, players: game.players.map((old, i) => (String(i) === key ? name : old)) };
  const color = TACTA_COLORS.find((c) => c === key);
  return color ? { ...game, players: { ...game.players, [color]: name } } : game;
}

/** Reads a saved game, or returns null when the text is not one. */
export function parseGame(text: string): Game | null {
  try {
    const game = JSON.parse(text) as Partial<Game> | null;
    if (game?.version !== 2 || typeof game.id !== 'string' || typeof game.playedAt !== 'number')
      return null;
    const valid =
      game.type === 'tacta'
        ? !!game.photo && Array.isArray(game.dots) && !!game.players
        : game.type === 'pad' && Array.isArray(game.players) && Array.isArray(game.rounds);
    return valid ? (game as Game) : null;
  } catch {
    return null;
  }
}
