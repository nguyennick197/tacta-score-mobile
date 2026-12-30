import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addCard, changeCard, removeCard, restackCard, usedCards } from '../lib/board/edit.ts';
import type { Board } from '../lib/board/layout.ts';
import { isEdited, latest, push, startHistory, undo } from '../lib/history.ts';
import { median } from '../lib/math.ts';
import { toggleDot, type Dot } from '../lib/vision/detectDots.ts';
import { place } from './helpers.ts';

const keys = (board: Board) => board.cards.map((c) => c.key).join('');
const abc: Board = {
  unit: 1,
  cards: [place('a', '3-circle', { unsure: true }), place('b', '1-square', { x: 900 }), place('c', '2-circle', { x: 1800 })],
};

test('changing a card clears its doubt and leaves the old board alone', () => {
  const next = changeCard(abc, 'a', { flipped: true });
  assert.equal(next.cards[0].flipped, true);
  assert.equal(next.cards[0].unsure, false);
  assert.equal(abc.cards[0].flipped, false);
  assert.equal(changeCard(abc, 'gone', { flipped: true }), abc);
});

test('a moved card snaps only when asked to', () => {
  const board = addCard({ unit: 1, cards: [place('low', '3-circle')] }, place('high', '5-square', { angle: Math.PI }));
  const near = { x: 6, y: 117 };
  assert.equal(changeCard(board, 'high', near).cards[1].y, 117);
  assert.ok(Math.abs(changeCard(board, 'high', near, true).cards[1].y - 110.3) < 0.01);
});

test('cards can be restacked and removed', () => {
  assert.equal(keys(restackCard(abc, 'a', 'top')), 'bca');
  assert.equal(keys(restackCard(abc, 'c', 'bottom')), 'cab');
  assert.equal(keys(removeCard(abc, 'b')), 'ac');
  assert.deepEqual(usedCards(removeCard(abc, 'b')), new Set(['blue/3-circle', 'blue/2-circle']));
});

test('undo returns to the previous state but never drops the first', () => {
  const add = (n: number) => (v: number) => v + n;
  // Two changes in a row both count, even before the screen is redrawn.
  const h = push(push(startHistory(1), add(1)), add(1));
  assert.equal(latest(h), 3);
  assert.equal(latest(undo(h)), 2);
  assert.equal(isEdited(undo(undo(h))), false);
  assert.equal(latest(undo(undo(undo(h)))), 1);
});

test('a tap removes the nearest dot in reach, or else adds one', () => {
  const dot = (x: number): Dot => ({ x, y: 0, r: 3, color: 'blue', confidence: 1 });
  const dots = [dot(0), dot(10)];
  assert.deepEqual(toggleDot(dots, dot(7), 8).map((d) => d.x), [0]);
  assert.deepEqual(toggleDot(dots, dot(30), 8).map((d) => d.x), [0, 10, 30]);
});

test('median takes the upper middle value and falls back when empty', () => {
  assert.equal(median([4, 1, 3, 2]), 3);
  assert.equal(median([], 7), 7);
});
