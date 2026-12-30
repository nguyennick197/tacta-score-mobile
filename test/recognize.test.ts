import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARDS } from '../lib/board/cards.ts';
import { flatten, isSteep, scoreBoard, visibleDots } from '../lib/board/layout.ts';
import { recognizeCards, toBoardLayout, type FoundCard } from '../lib/recognize/recognize.ts';
import { detectDots, type RgbaImage } from '../lib/vision/detectDots.ts';
import { enlarge, lean, load, relight } from './helpers.ts';

const names = (cards: FoundCard[]) => cards.map((c) => `${c.color ?? 'white'} ${c.cardId}`).sort();
const read = (img: RgbaImage) => recognizeCards(img, detectDots(img));

test('every card of a full deck is named correctly', () => {
  const cards = read(load('deck.png'));
  // Columns of three as laid out in the photo, left to right, top to bottom.
  const expected = [
    ['1-square', '1-triangle', '1-circle'],
    ['2-square', '2-circle', '2-triangle'],
    ['3-circle', '3-square', '3-triangle'],
    ['4-square', '4-triangle', '4-circle'],
    ['5-square', '5-circle', '5-triangle'],
    ['6-triangle', '6-circle', '6-square'],
  ];
  assert.equal(cards.length, 18);
  const byColumn = [...cards].sort((a, b) => a.pose.cx - b.pose.cx);
  expected.forEach((column, i) => {
    const found = byColumn.slice(i * 3, i * 3 + 3).sort((a, b) => a.pose.cy - b.pose.cy);
    assert.deepEqual(found.map((c) => c.cardId), column);
  });
  assert.ok(cards.every((c) => c.color === 'purple' && !c.flipped));
});

test('rulebook example: cards, sides and layers give the printed scores', () => {
  const cards = read(load('rulebook.png'));
  assert.deepEqual(
    names(cards),
    [
      'blue 2-circle', 'blue 3-square', 'green 3-square', 'green 5-circle', 'orange 2-square',
      'pink 5-circle', 'purple 3-triangle', 'purple 4-triangle', 'purple 5-circle',
      'red 2-square', 'red 6-circle', 'white start',
    ].sort(),
  );
  assert.deepEqual(scoreBoard(toBoardLayout(cards)), {
    blue: 5, green: 8, orange: 0, pink: 5, purple: 7, red: 7,
  });
});

const game = load('game.png');
for (const [light, img] of [
  ['as shot', game],
  ['warm light', relight(game, [1.12, 1, 0.8])],
  ['shadow across table', relight(game, [1, 1, 1], 0.7)],
  ['dim', relight(game, [0.5, 0.5, 0.5])],
  ['1.6 times larger', enlarge(game, 1.6)],
  ['2.3 times larger', enlarge(game, 2.3)],
] as const) {
  test(`real game, ${light}: all 54 cards and the starting card, matching the dots`, () => {
    const dots = detectDots(img);
    const cards = recognizeCards(img, dots);
    const all = ['blue', 'green', 'purple'].flatMap((c) => CARDS.map((k) => `${c} ${k.id}`));
    assert.deepEqual(names(cards), [...all, 'white start'].sort());

    const board = toBoardLayout(cards);
    assert.deepEqual(scoreBoard(board), {
      blue: 48, green: 47, orange: 0, pink: 0, purple: 48, red: 0,
    });
    // Each dot the layout predicts must be a dot of that color in the photo.
    for (const d of visibleDots(board)) {
      const near = dots.some((p) => {
        const [x, y] = flatten(board.tilt!, p.x, p.y);
        return p.color === d.color && Math.hypot(x - d.x, y - d.y) < 10 * board.unit;
      });
      assert.ok(near, `${d.color} dot at ${Math.round(d.x)}, ${Math.round(d.y)}`);
    }
  });
}

test('only photos taken at a steep angle get the retake tip', () => {
  const steep = (img: RgbaImage) => isSteep(toBoardLayout(read(img)).tilt, img);
  for (const name of ['game.png', 'deck.png', 'rulebook.png', 'cards.png'])
    assert.equal(steep(load(name)), false, name);
  assert.equal(steep(lean(game, 0.1)), false, 'slight lean');
  assert.equal(steep(lean(game, 0.4)), true, 'strong lean');
});
