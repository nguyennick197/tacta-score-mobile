import { cardIdentity, type Board, type PlacedCard } from './layout.ts';
import { snapCard } from './snap.ts';

/** Edits to a board. Each returns a new board and leaves the old one for undo. */

const withCards = (board: Board, cards: PlacedCard[]): Board => ({ ...board, cards });

const replaceCard = (board: Board, card: PlacedCard): Board =>
  withCards(board, board.cards.map((c) => (c.key === card.key ? card : c)));

/** Changes one card. With `snap`, it then jumps onto a matching shape nearby. */
export function changeCard(
  board: Board,
  key: string,
  change: Partial<Omit<PlacedCard, 'key'>>,
  snap = false,
): Board {
  const card = board.cards.find((c) => c.key === key);
  if (!card) return board;
  // The user has now looked at this card, so it is no longer in doubt.
  const changed = replaceCard(board, { ...card, ...change, unsure: false });
  const snapped = snap && snapCard(changed, key);
  return snapped ? replaceCard(changed, snapped) : changed;
}

/** The user says a doubtful card is right as it is. */
export const confirmCard = (board: Board, key: string): Board => changeCard(board, key, {});

export const addCard = (board: Board, card: PlacedCard): Board =>
  withCards(board, [...board.cards, card]);

export const removeCard = (board: Board, key: string): Board =>
  withCards(board, board.cards.filter((c) => c.key !== key));

export function restackCard(board: Board, key: string, to: 'top' | 'bottom'): Board {
  const card = board.cards.find((c) => c.key === key);
  if (!card) return board;
  const rest = board.cards.filter((c) => c !== card);
  return withCards(board, to === 'top' ? [...rest, card] : [card, ...rest]);
}

/** Identities of every card on the board, for marking them as taken. */
export const usedCards = (board: Board): Set<string> => new Set(board.cards.map(cardIdentity));
