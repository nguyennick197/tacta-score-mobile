import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARDS } from '../lib/board/cards.ts';
import { duplicateKeys, flatten, flattenMatrix, scoreBoard, type Board, type PlacedCard } from '../lib/board/layout.ts';
import { snapCard } from '../lib/board/snap.ts';

const place = (key: string, cardId: string, more: Partial<PlacedCard> = {}): PlacedCard => ({
  key, cardId, color: 'blue', flipped: false, x: 0, y: 0, angle: 0, ...more,
});

test('every card shows as many dots as its value, once per value and suit', () => {
  assert.equal(new Set(CARDS.map((c) => c.id)).size, 18);
  for (const card of CARDS) {
    const board: Board = { unit: 2, cards: [place('a', card.id)] };
    assert.equal(scoreBoard(board).blue, card.value, card.id);
  }
});

test('a card on top hides the dots beneath it', () => {
  const low = place('low', '3-circle'); // three dots along the bottom edge
  const high = place('high', '1-square', { color: 'red', y: 115 });
  assert.equal(scoreBoard({ unit: 1, cards: [low, high] }).blue, 0);
  assert.equal(scoreBoard({ unit: 1, cards: [high, low] }).blue, 3);
});

test('a roughly placed card snaps so the outlines line up', () => {
  const low = place('low', '3-circle');
  // Bottom strip over bottom strip, so the top card is upside down.
  const high = place('high', '5-square', { color: 'red', x: 6, y: 117, angle: Math.PI - 0.15 });
  const snapped = snapCard({ unit: 1, cards: [low, high] }, 'high');
  assert.ok(snapped);
  assert.ok(Math.abs(snapped.x) < 0.01);
  assert.ok(Math.abs(snapped.y - 110.3) < 0.01);
  assert.ok(Math.abs(snapped.angle - Math.PI) < 0.01);
});

test('nothing nearby means no snap', () => {
  const cards = [place('low', '3-circle'), place('high', '5-square', { x: 400 })];
  assert.equal(snapCard({ unit: 1, cards }, 'high'), null);
});

test('two copies of one card are flagged', () => {
  const cards = [place('a', '3-circle'), place('b', '3-circle'), place('c', '3-circle', { color: 'red' })];
  assert.deepEqual([...duplicateKeys({ unit: 1, cards })].sort(), ['a', 'b']);
});

test('the photo matrix agrees with the position mapping', () => {
  const tilt = { cx: 500, cy: 400, kx: 1e-4, ky: -2e-4 };
  const m = flattenMatrix(tilt);
  for (const [x, y] of [[0, 0], [500, 400], [1000, 100]]) {
    const w = m[6] * x + m[7] * y + m[8];
    const [ex, ey] = flatten(tilt, x, y);
    assert.ok(Math.abs((m[0] * x + m[1] * y + m[2]) / w - ex) < 1e-6);
    assert.ok(Math.abs((m[3] * x + m[4] * y + m[5]) / w - ey) < 1e-6);
  }
});
