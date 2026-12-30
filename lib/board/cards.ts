/**
 * The 18 card layouts shared by all six colors, measured from the rulebook's
 * vector art. Units: 1 = 1% of the card's width. Origin at the card's centre,
 * x right, y down, with the badge upright.
 */

export const CARD_W = 100;
export const CARD_H = 140;
export const HALF_W = CARD_W / 2;
export const HALF_H = CARD_H / 2;
export const CARD_CORNER = 5;
/** Distance from the card's edge to its white outline. */
export const OUTLINE = 4.7;
export const DOT_R = 3.5;

export type Suit = 'square' | 'circle' | 'triangle';
export type Point = readonly [number, number];

type Side = 'T' | 'R' | 'B' | 'L';
type Corner = 'TL' | 'TR' | 'BL' | 'BR';
/** `tab` is the inset rectangle on a long edge; `strip` runs edge to edge. */
type ShapeSpec =
  | { kind: 'corner' | 'square'; at: Corner; dots: number }
  | { kind: 'tri' | 'strip' | 'tab'; at: Side; dots: number };

export interface Shape {
  kind: ShapeSpec['kind'];
  dots: Point[];
  filled: boolean;
  /** Region covered by the shape, out to the card's edge. */
  polygon: Point[];
  /** Inner white lines, as an open path. */
  line: Point[];
}

export interface CardDef {
  /** For example "4-circle". */
  id: string;
  value: number;
  suit: Suit;
  shapes: Shape[];
}

function build(spec: ShapeSpec): Shape {
  let polygon: Point[];
  let line: Point[];
  let dots: Point[];
  if (spec.kind === 'corner' || spec.kind === 'square') {
    const sx = spec.at[1] === 'L' ? 1 : -1;
    const sy = spec.at[0] === 'T' ? 1 : -1;
    // Offsets are measured inwards from the corner.
    const p = (x: number, y: number): Point => [sx * (x - HALF_W), sy * (y - HALF_H)];
    if (spec.kind === 'corner') {
      polygon = [p(0, 0), p(50, 0), p(0, 50)];
      line = [p(45.5, OUTLINE), p(OUTLINE, 45.5)];
      dots = spec.dots ? [p(17, 17)] : [];
    } else {
      polygon = [p(0, 0), p(49.5, 0), p(49.5, 49.5), p(0, 49.5)];
      line = [p(49.5, OUTLINE), p(49.5, 49.5), p(OUTLINE, 49.5)];
      dots = spec.dots ? [p(17.6, 17.6), p(36.2, 36.2)] : [];
    }
  } else {
    const onShortEdge = spec.at === 'T' || spec.at === 'B';
    const half = onShortEdge ? HALF_W : HALF_H;
    const depth0 = onShortEdge ? HALF_H : HALF_W;
    // `strip` and `tab` space their dots evenly along the middle.
    const dotRow = () => Array.from({ length: spec.dots }, (_, i) => p((i - (spec.dots - 1) / 2) * 24, 14.8));
    // (along the edge from its middle, inwards from the edge)
    const p = (a: number, d: number): Point =>
      spec.at === 'T'
        ? [a, d - depth0]
        : spec.at === 'B'
          ? [a, depth0 - d]
          : spec.at === 'L'
            ? [d - depth0, a]
            : [depth0 - d, a];
    if (spec.kind === 'tri') {
      polygon = [p(-33.7, 0), p(33.7, 0), p(0, 33.7)];
      line = [p(-29, OUTLINE), p(0, 33.7), p(29, OUTLINE)];
      dots = spec.dots ? [p(0, 17)] : [];
    } else if (spec.kind === 'strip') {
      polygon = [p(-half, 0), p(half, 0), p(half, 25), p(-half, 25)];
      line = [p(OUTLINE - half, 25), p(half - OUTLINE, 25)];
      dots = dotRow();
    } else {
      polygon = [p(-46.5, 0), p(46.5, 0), p(46.5, 25), p(-46.5, 25)];
      line = [p(-46.5, OUTLINE), p(-46.5, 25), p(46.5, 25), p(46.5, OUTLINE)];
      dots = dotRow();
    }
  }
  return { kind: spec.kind, dots, filled: spec.dots > 0, polygon, line };
}

const card = (value: number, suit: Suit, ...shapes: ShapeSpec[]): CardDef => ({
  id: `${value}-${suit}`,
  value,
  suit,
  shapes: shapes.map(build),
});
const corner = (at: Corner, dots = 0): ShapeSpec => ({ kind: 'corner', at, dots });
const square = (at: Corner, dots = 0): ShapeSpec => ({ kind: 'square', at, dots });
const tri = (at: Side, dots = 0): ShapeSpec => ({ kind: 'tri', at, dots });
const strip = (at: Side, dots = 0): ShapeSpec => ({ kind: 'strip', at, dots });
const tab = (at: Side, dots = 0): ShapeSpec => ({ kind: 'tab', at, dots });

export const CARDS: readonly CardDef[] = [
  card(1, 'square', corner('TL', 1), corner('BL'), strip('R')),
  card(1, 'triangle', square('TL'), tab('R'), corner('BL', 1)),
  card(1, 'circle', square('TL'), tri('R', 1), strip('B')),
  card(2, 'square', square('TL', 2), tri('R'), strip('B')),
  card(2, 'circle', square('TR'), tri('L', 1), corner('BR', 1)),
  card(2, 'triangle', tri('T', 1), tri('R'), corner('BL', 1)),
  card(3, 'circle', tri('L'), corner('TR'), strip('B', 3)),
  card(3, 'square', square('TL', 2), tri('R'), corner('BL', 1)),
  card(3, 'triangle', tab('L', 3), corner('TR'), tri('B')),
  card(4, 'square', tri('T', 1), tab('R', 3), corner('BL')),
  card(4, 'triangle', corner('TL', 1), tri('R'), strip('B', 3)),
  card(4, 'circle', corner('TL'), corner('BL'), strip('R', 4)),
  card(5, 'square', square('TL', 2), tri('R'), strip('B', 3)),
  card(5, 'circle', tri('T', 1), tab('L', 3), corner('BR', 1)),
  card(5, 'triangle', tri('L', 1), strip('R', 4)),
  card(6, 'triangle', strip('L', 4), corner('TR', 1), corner('BR', 1)),
  card(6, 'circle', tri('T', 1), tri('L', 1), tri('R', 1), strip('B', 3)),
  card(6, 'square', square('TL', 2), strip('R', 4), corner('BL')),
];

/** The white starting card shows every shape at once, all hollow. */
export const START_CARD: CardDef = {
  id: 'start',
  value: 0,
  suit: 'square',
  shapes: [
    ...(['TL', 'TR', 'BL', 'BR'] as const).flatMap((at) => [corner(at), square(at)]),
    ...(['T', 'R', 'B', 'L'] as const).flatMap((at) => [tri(at), strip(at)]),
  ].map(build),
};

export const CARD_BY_ID: Readonly<Record<string, CardDef>> = Object.fromEntries(
  [...CARDS, START_CARD].map((c) => [c.id, c]),
);
