import { CARD_BY_ID, CARD_H, CARD_W, type Point, type Shape } from './cards.ts';
import { toBoard, type Board, type PlacedCard } from './layout.ts';

/**
 * Cards connect by laying a shape over a matching shape. The two bodies then lie
 * on opposite sides, so the shapes share a centre and point in opposite
 * directions. Centres are measured between the white lines, because it is the
 * outlines that line up, not the card edges. That holds for every legal connection and is all snapping needs.
 */
interface Socket {
  /** Shapes connect only when their fits are paired in FITS. */
  fit: 'corner' | 'tri' | 'square' | 'long' | 'short';
  center: Point;
  /** Direction from the shape into the card's body, in radians. */
  inward: number;
}

/** A corner triangle fills an edge triangle and the other way round. */
const FITS: Record<Socket['fit'], Socket['fit']> = {
  corner: 'tri',
  tri: 'corner',
  square: 'square',
  long: 'long',
  short: 'short',
};

const HW = CARD_W / 2;
const HH = CARD_H / 2;

function socketOf(shape: Shape): Socket {
  if (shape.kind === 'corner' || shape.kind === 'square') {
    const [x, y] = shape.polygon[0];
    const sx = -Math.sign(x);
    const sy = -Math.sign(y);
    const d = shape.kind === 'corner' ? 14.9 : 27.1;
    return {
      fit: shape.kind,
      center: [x + sx * d, y + sy * d],
      inward: Math.atan2(sy, sx),
    };
  }
  // The polygon starts with two points on the card's edge.
  const [a, b] = shape.polygon;
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;
  const onShortEdge = Math.abs(my) > Math.abs(mx);
  const dir: Point = onShortEdge ? [0, -Math.sign(my)] : [-Math.sign(mx), 0];
  const depth = shape.kind === 'tri' ? 19.2 : 14.85;
  return {
    fit: shape.kind === 'tri' ? 'tri' : shape.kind === 'strip' && !onShortEdge ? 'long' : 'short',
    center: [mx + dir[0] * depth, my + dir[1] * depth],
    inward: Math.atan2(dir[1], dir[0]),
  };
}

const SOCKETS: Record<string, Socket[]> = Object.fromEntries(
  Object.entries(CARD_BY_ID).map(([id, c]) => [id, c.shapes.map(socketOf)]),
);

function sockets(card: PlacedCard): Socket[] {
  if (!card.flipped) return SOCKETS[card.cardId];
  return SOCKETS[card.cardId].map((s) => ({
    fit: s.fit,
    center: [-s.center[0], s.center[1]],
    inward: Math.PI - s.inward,
  }));
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const MAX_SHIFT = 20;
const MAX_TURN = (25 * Math.PI) / 180;

/**
 * The nearest legal position for a card that was dropped roughly in place, or
 * null when nothing below it is close to matching.
 */
export function snapCard(board: Board, key: string): PlacedCard | null {
  const at = board.cards.findIndex((c) => c.key === key);
  if (at < 0) return null;
  const card = board.cards[at];
  const { unit } = board;
  let best: PlacedCard | null = null;
  let bestCost = 1;
  for (const under of board.cards.slice(0, at)) {
    if (Math.hypot(under.x - card.x, under.y - card.y) > 2 * Math.hypot(HW, HH) * unit) continue;
    for (const target of sockets(under)) {
      const [tx, ty] = toBoard(under, unit, target.center);
      for (const mine of sockets(card)) {
        if (FITS[mine.fit] !== target.fit) continue;
        const angle = under.angle + target.inward + Math.PI - mine.inward;
        const turn = wrap(angle - card.angle);
        if (Math.abs(turn) > MAX_TURN) continue;
        const [ox, oy] = toBoard({ ...card, x: 0, y: 0, angle: card.angle + turn }, unit, mine.center);
        const x = tx - ox;
        const y = ty - oy;
        const shift = Math.hypot(x - card.x, y - card.y) / unit;
        const cost = shift / MAX_SHIFT + Math.abs(turn) / MAX_TURN / 2;
        if (shift > MAX_SHIFT || cost >= bestCost) continue;
        bestCost = cost;
        best = { ...card, x, y, angle: card.angle + turn };
      }
    }
  }
  return best;
}
