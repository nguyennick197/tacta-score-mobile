import { scoreDots, type Scores, type TactaColor } from '../vision/colors.ts';
import { CARD_BY_ID, HALF_H, HALF_W, type Point } from './cards.ts';

/**
 * Camera tilt: maps the photo onto a flat table seen from straight above. The
 * photo is unchanged at (cx, cy); kx and ky are how fast it shrinks away from it.
 */
export interface Tilt {
  cx: number;
  cy: number;
  kx: number;
  ky: number;
}

/** Change in viewing distance across the photo, relative to its middle. */
const STEEP = 0.25;

/** True when the camera was tilted enough to make the rebuilt board unreliable. */
export const isSteep = (t: Tilt | undefined, photo: { width: number; height: number }) =>
  !!t && Math.hypot(t.kx, t.ky) * Math.max(photo.width, photo.height) > STEEP;

/** Photo position to table position. */
export const flatten = (t: Tilt, x: number, y: number): Point => {
  const dx = x - t.cx;
  const dy = y - t.cy;
  const w = 1 + t.kx * dx + t.ky * dy;
  return [t.cx + dx / w, t.cy + dy / w];
};

/** `flatten` as a row-major 3x3 matrix, for drawing the photo under the cards. */
export const flattenMatrix = ({ cx, cy, kx, ky }: Tilt): number[] => {
  const w = 1 - kx * cx - ky * cy;
  return [
    1 + cx * kx, cx * ky, cx * w - cx,
    cy * kx, 1 + cy * ky, cy * w - cy,
    kx, ky, w,
  ];
};

/**
 * A card on the board. Positions are on the flattened table, in photo pixels;
 * the angle is in radians.
 */
export interface PlacedCard {
  key: string;
  cardId: string;
  /** Null for the starting card. */
  color: TactaColor | null;
  flipped: boolean;
  x: number;
  y: number;
  angle: number;
  /** Set when recognition was doubtful; cleared once the user edits the card. */
  unsure?: boolean;
}

/** Cards from bottom to top, all drawn at one scale (pixels per card unit). */
export interface Board {
  unit: number;
  cards: PlacedCard[];
  tilt?: Tilt;
}

export const toBoard = (c: PlacedCard, unit: number, [X, Y]: Point): Point => {
  const cos = Math.cos(c.angle) * unit;
  const sin = Math.sin(c.angle) * unit;
  return [c.x + cos * X - sin * Y, c.y + sin * X + cos * Y];
};

/** Inverse of `toBoard`: board position to card units. */
export const toCardUnits = (c: PlacedCard, unit: number, x: number, y: number): Point => {
  const cos = Math.cos(c.angle);
  const sin = Math.sin(c.angle);
  const dx = (x - c.x) / unit;
  const dy = (y - c.y) / unit;
  return [cos * dx + sin * dy, cos * dy - sin * dx];
};

export const covers = (c: PlacedCard, unit: number, x: number, y: number): boolean => {
  const [X, Y] = toCardUnits(c, unit, x, y);
  return Math.abs(X) <= HALF_W && Math.abs(Y) <= HALF_H;
};

export interface BoardDot {
  x: number;
  y: number;
  color: TactaColor;
  cardKey: string;
}

/** Every dot not covered by a card higher in the stack. */
export function visibleDots({ unit, cards }: Pick<Board, 'unit' | 'cards'>): BoardDot[] {
  const out: BoardDot[] = [];
  cards.forEach((card, i) => {
    if (!card.color) return;
    for (const shape of CARD_BY_ID[card.cardId].shapes) {
      for (const [dx, dy] of shape.dots) {
        const [x, y] = toBoard(card, unit, [card.flipped ? -dx : dx, dy]);
        if (cards.slice(i + 1).some((c) => covers(c, unit, x, y))) continue;
        out.push({ x, y, color: card.color, cardKey: card.key });
      }
    }
  });
  return out;
}

export const scoreBoard = (board: Board): Scores => scoreDots(visibleDots(board));

/** Tells printed cards apart: a deck holds one of each. */
export const cardIdentity = ({ color, cardId }: Pick<PlacedCard, 'color' | 'cardId'>) =>
  `${color}/${cardId}`;

/** Keys of cards that appear more than once, which a real deck cannot do. */
export function duplicateKeys({ cards }: Board): Set<string> {
  const byCard = new Map<string, string[]>();
  for (const c of cards) {
    const id = cardIdentity(c);
    byCard.set(id, [...(byCard.get(id) ?? []), c.key]);
  }
  return new Set([...byCard.values()].filter((keys) => keys.length > 1).flat());
}

/** Cards worth a second look by the user, from bottom to top. */
export function doubtfulCards(board: Board): PlacedCard[] {
  const duplicates = duplicateKeys(board);
  return board.cards.filter((c) => c.unsure || duplicates.has(c.key));
}

/** The doubtful card to look at after this one, starting over at the end. */
export function nextDoubtful(board: Board, after: string | null): PlacedCard | null {
  const at = board.cards.findIndex((c) => c.key === after);
  const doubtful = doubtfulCards(board).filter((c) => c.key !== after);
  return doubtful.find((c) => board.cards.indexOf(c) > at) ?? doubtful[0] ?? null;
}
