import assert from 'node:assert/strict';
import { test } from 'node:test';
import { confirmCard } from '../lib/board/edit.ts';
import { doubtfulCards, nextDoubtful, type Board } from '../lib/board/layout.ts';
import { colorsInPlay, finalScores, parseGame, playersForRematch, type Game } from '../lib/games/game.ts';
import { buildReport, parseReport } from '../lib/games/report.ts';
import { headline, rank } from '../lib/games/results.ts';
import { isLevel, tiltOf } from '../lib/level.ts';
import type { Dot } from '../lib/vision/detectDots.ts';
import { place } from './helpers.ts';

const dot = (color: Dot['color']): Dot => ({ x: 0, y: 0, r: 3, color, confidence: 1 });
const board: Board = {
  unit: 1,
  cards: [place('a', '3-circle'), place('b', '1-square', { x: 900, color: 'red' })],
};
const game = (more: Partial<Game> = {}): Game => ({
  version: 1, id: '1', playedAt: 1, photo: { width: 9, height: 9, dotRadius: 3, tooSmall: false },
  dots: [dot('blue'), dot('blue')], board, dotsEdited: false, boardEdited: false,
  counted: 'photo', players: { blue: 'Ann' }, ...more,
});

test('the score comes from the photo or the board, as the user chose', () => {
  assert.equal(finalScores(game()).blue, 2);
  assert.equal(finalScores(game({ counted: 'board' })).blue, 3);
  assert.equal(finalScores(game({ counted: 'board', board: null })).blue, 2);
});

test('a player whose dots are all covered is still in the game', () => {
  assert.deepEqual(colorsInPlay(game()), ['blue', 'red']);
  assert.deepEqual(colorsInPlay(game({ board: null })), ['blue']);
});

test('names carry over only when the same colors play again', () => {
  const next = game({ players: {} });
  assert.deepEqual(playersForRematch(next, game()), { blue: 'Ann' });
  assert.deepEqual(playersForRematch(next, game({ board: null })), {});
  assert.deepEqual(playersForRematch(next, undefined), {});
});

test('a saved game reads back the same, and damaged files are ignored', () => {
  assert.deepEqual(parseGame(JSON.stringify(game())), game());
  for (const text of ['', 'null', '{}', '{"version":2}', JSON.stringify(game()).slice(0, -5)])
    assert.equal(parseGame(text), null, text);
});

test('equal scores share a place and the victory', () => {
  const scores = { blue: 7, green: 9, orange: 0, pink: 9, purple: 3, red: 9 };
  const colors = ['blue', 'green', 'pink', 'purple'] as const;
  const standings = rank(colors, scores);
  assert.deepEqual(standings.map((s) => [s.color, s.place]), [['green', 1], ['pink', 1], ['blue', 3], ['purple', 4]]);
  const name = (c: string) => c;
  assert.equal(headline(standings, name), 'green and pink share the victory!');
  assert.equal(headline(rank(['blue', 'purple'], scores), name), 'blue wins!');
  assert.equal(headline(rank(['green', 'pink', 'red'], scores), name), 'green, pink and red share the victory!');
  assert.equal(headline([], name), 'No dots counted');
});

test('a report holds the corrected answer but no names', () => {
  const text = JSON.stringify(buildReport(game({ counted: 'board' }), 'AAAA'));
  assert.ok(!text.includes('Ann'));
  const report = parseReport(text);
  assert.equal(report.scores.blue, 3);
  assert.deepEqual(report.cards?.map((c) => c.cardId), ['3-circle', '1-square']);
  assert.equal(buildReport(game(), 'AAAA').cards, null);
  assert.throws(() => parseReport('{"kind":"other"}'), /not a TACTA Score report/);
});

test('doubtful cards are visited in turn until none are left', () => {
  const cards = [
    place('a', '1-circle', { unsure: true }), place('b', '2-circle'),
    place('c', '3-circle', { unsure: true }), place('d', '4-circle'), place('e', '4-circle'),
  ];
  let b: Board = { unit: 1, cards };
  assert.deepEqual(doubtfulCards(b).map((c) => c.key), ['a', 'c', 'd', 'e']);
  assert.equal(nextDoubtful(b, null)?.key, 'a');
  assert.equal(nextDoubtful(b, 'a')?.key, 'c');
  assert.equal(nextDoubtful(b, 'e')?.key, 'a');
  b = confirmCard({ unit: 1, cards: cards.slice(0, 2) }, 'a');
  assert.equal(nextDoubtful(b, 'a'), null);
});

test('tilt is the same on iOS and Android, which report opposite signs', () => {
  const ios = tiltOf({ x: 0.5, y: 0, z: -0.866 });
  const android = tiltOf({ x: -0.5, y: 0, z: 0.866 });
  assert.ok(Math.abs(ios.right - 30) < 0.1);
  assert.ok(Math.abs(android.right - 30) < 0.1);
  assert.ok(isLevel(tiltOf({ x: 0.03, y: -0.05, z: -1 })));
  assert.ok(!isLevel(tiltOf({ x: 0, y: -1, z: 0 })), 'held upright');
});
