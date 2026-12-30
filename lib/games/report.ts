import type { PlacedCard } from '../board/layout.ts';
import type { Scores, TactaColor } from '../vision/colors.ts';
import { finalScores, type TactaGame } from './tacta.ts';

/** What a photo should have given, as corrected by the user. */
export interface Expected {
  scores: Scores;
  /** Null when only the dots were checked. */
  cards: { cardId: string; color: TactaColor | null; flipped: boolean }[] | null;
}

/** A wrongly scored photo with the right answer. Player names stay out of it. */
export interface Report extends Expected {
  kind: 'tacta-report';
  version: 1;
  /** PNG, because the tests read it without the loss of another JPEG round. */
  photoBase64: string;
}

const identify = ({ cardId, color, flipped }: PlacedCard) => ({ cardId, color, flipped });

export const buildReport = (game: TactaGame, photoBase64: string): Report => ({
  kind: 'tacta-report',
  version: 1,
  scores: finalScores(game),
  cards: game.counted === 'board' && game.board ? game.board.cards.map(identify) : null,
  photoBase64,
});

export function parseReport(text: string): Report {
  const report = JSON.parse(text) as Partial<Report> | null;
  if (report?.kind !== 'tacta-report' || !report.scores || typeof report.photoBase64 !== 'string')
    throw new Error('This file is not a score report.');
  if (report.version !== 1) throw new Error(`Unknown report version ${String(report.version)}.`);
  return report as Report;
}
