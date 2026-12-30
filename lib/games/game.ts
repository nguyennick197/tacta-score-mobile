import { scoreBoard, type Board } from '../board/layout.ts';
import { scoreDots, TACTA_COLORS, type Scores, type TactaColor } from '../vision/colors.ts';
import type { Dot } from '../vision/detectDots.ts';

/** The photo as analysed. Dots and cards are positioned in its pixels. */
export interface PhotoInfo {
  width: number;
  height: number;
  dotRadius: number;
  /** Dots so small that the count is unreliable. */
  tooSmall: boolean;
}

/** A photo together with where its file is right now. */
export interface Photo extends PhotoInfo {
  uri: string;
}

export type Players = Partial<Record<TactaColor, string>>;

/** One scored game, as saved on the device. */
export interface Game {
  version: 1;
  id: string;
  /** Milliseconds since 1970. */
  playedAt: number;
  photo: PhotoInfo;
  dots: readonly Dot[];
  /** Null until the board has been rebuilt. */
  board: Board | null;
  /** Whether the user corrected them, which makes advice about the photo moot. */
  dotsEdited: boolean;
  boardEdited: boolean;
  /** Which of the two the user took the score from. */
  counted: 'photo' | 'board';
  players: Players;
}

export const finalScores = ({ counted, board, dots }: Game): Scores =>
  counted === 'board' && board ? scoreBoard(board) : scoreDots(dots);

/** Colors that took part: a player can have cards on the table and no dots left. */
export function colorsInPlay(game: Game): TactaColor[] {
  const scores = finalScores(game);
  return TACTA_COLORS.filter(
    (c) => scores[c] > 0 || game.board?.cards.some((card) => card.color === c),
  );
}

/** Names for a new game: a rematch between the same colors keeps the last ones. */
export function playersForRematch(game: Game, last: Game | undefined): Players {
  if (!last || colorsInPlay(last).join() !== colorsInPlay(game).join()) return {};
  return { ...last.players };
}

/** Reads a saved game, or returns null when the text is not one. */
export function parseGame(text: string): Game | null {
  try {
    const game = JSON.parse(text) as Partial<Game> | null;
    const valid =
      game?.version === 1 &&
      typeof game.id === 'string' &&
      typeof game.playedAt === 'number' &&
      !!game.photo &&
      Array.isArray(game.dots);
    return valid ? (game as Game) : null;
  } catch {
    return null;
  }
}
