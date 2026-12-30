import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scoreDots } from '../lib/vision/colors.ts';
import { detectDots, type RgbaImage } from '../lib/vision/detectDots.ts';
import { load, relight } from './helpers.ts';

// Counted by hand, card by card (18 cards per colour).
const GAME = { blue: 48, green: 47, orange: 0, pink: 0, purple: 48, red: 0 };
// Official scores printed on page 6 of the rulebook.
const RULEBOOK = { blue: 5, green: 8, orange: 0, pink: 5, purple: 7, red: 7 };
// Six loose cards, plus one purple dot visible on the stack at the top edge.
const CARDS = { blue: 5, green: 3, orange: 6, pink: 1, purple: 4, red: 5 };

// All 18 cards of one color: 3 x (1 + 2 + 3 + 4 + 5 + 6).
const DECK = { blue: 0, green: 0, orange: 0, pink: 0, purple: 63, red: 0 };

for (const [name, expected] of [
  ['game.png', GAME],
  ['rulebook.png', RULEBOOK],
  ['cards.png', CARDS],
  ['deck.png', DECK],
] as const) {
  const img = load(name);
  const check = (i: RgbaImage) => assert.deepEqual(scoreDots(detectDots(i)), expected);
  test(`${name}: as shot`, () => check(img));
  test(`${name}: dim`, () => check(relight(img, [0.5, 0.5, 0.5])));
  test(`${name}: warm light`, () => check(relight(img, [1.12, 1, 0.8])));
  test(`${name}: cool light`, () => check(relight(img, [0.88, 1, 1.12])));
  test(`${name}: shadow across table`, () => check(relight(img, [1, 1, 1], 0.4)));
}

test('blank image has no dots', () => {
  const data = new Uint8Array(100 * 100 * 4).fill(255);
  assert.deepEqual(detectDots({ width: 100, height: 100, data }), []);
});
