import assert from 'node:assert/strict';
import { test } from 'node:test';
import { confirmCard } from '../lib/board/edit.ts';
import { doubtfulCards, nextDoubtful, type Board } from '../lib/board/layout.ts';
import { parseGame, renamePlayer, resultOf } from '../lib/games/game.ts';
import { parsePoints, removeRound, setRound, totals, type PadGame } from '../lib/games/pad.ts';
import { buildReport, parseReport } from '../lib/games/report.ts';
import { headline, rank } from '../lib/games/results.ts';
import { colorsInPlay, finalScores, playersForRematch, type TactaGame } from '../lib/games/tacta.ts';
import { isLevel, tiltOf } from '../lib/level.ts';
import type { Dot } from '../lib/vision/detectDots.ts';
import { place } from './helpers.ts';

const dot = (color: Dot['color']): Dot => ({ x: 0, y: 0, r: 3, color, confidence: 1 });
const board: Board = {
  unit: 1,
  cards: [place('a', '3-circle'), place('b', '1-square', { x: 900, color: 'red' })],
};
const game = (more: Partial<TactaGame> = {}): TactaGame => ({
  version: 2, type: 'tacta', id: '1', playedAt: 1, photo: { width: 9, height: 9, dotRadius: 3, tooSmall: false },
  dots: [dot('blue'), dot('blue')], board, dotsEdited: false, boardEdited: false,
  counted: 'photo', players: { blue: 'Ann' }, ...more,
});

const pad = (more: Partial<PadGame> = {}): PadGame => ({
  version: 2, type: 'pad', id: '2', playedAt: 2, title: 'Hearts', players: ['Ann', '', 'Cal'],
  rounds: [[5, -2, null], [1, 8, 4]], lowestWins: false, finished: true, ...more,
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
  for (const saved of [game(), pad()]) assert.deepEqual(parseGame(JSON.stringify(saved)), saved);
  for (const text of ['', 'null', '{}', '{"version":2}', JSON.stringify({ ...pad(), type: 'other' }), JSON.stringify(game()).slice(0, -5)])
    assert.equal(parseGame(text), null, text);
});

test('equal scores share a place and the victory', () => {
  const entries = [['blue', 7], ['green', 9], ['pink', 9], ['purple', 3]]
    .map(([key, points]) => ({ key: String(key), points: Number(points) }));
  const places = (lowestWins: boolean) => rank(entries, lowestWins).map((s) => [s.key, s.place]);
  assert.deepEqual(places(false), [['green', 1], ['pink', 1], ['blue', 3], ['purple', 4]]);
  assert.deepEqual(places(true), [['purple', 1], ['blue', 2], ['green', 3], ['pink', 3]]);
  assert.equal(headline(['A'], true), 'A wins!');
  assert.equal(headline(['A', 'B'], true), 'A and B share the victory!');
  assert.equal(headline(['A', 'B', 'C'], true), 'A, B and C share the victory!');
  assert.equal(headline(['A'], false), 'A leads');
  assert.equal(headline(['A', 'B'], false), 'A and B are tied');
});

test('photo results use player names, or else the color', () => {
  const { headline: text, rows } = resultOf(game());
  assert.equal(text, 'Ann wins!');
  assert.deepEqual(rows.map((r) => [r.color, r.points, r.fallback]), [['blue', 2, 'Blue'], ['red', 0, 'Red']]);
  assert.equal(resultOf(game({ dots: [], board: null })).headline, 'No dots counted');
});

test('a score pad adds up rounds, and the highest or lowest total wins', () => {
  assert.deepEqual(totals(pad()), [6, 6, 4]);
  assert.equal(resultOf(pad()).headline, 'Ann and Player 2 share the victory!');
  assert.equal(resultOf(pad({ lowestWins: true })).headline, 'Cal wins!');
  assert.equal(resultOf(pad({ lowestWins: true, finished: false })).headline, 'Cal leads');
  assert.equal(resultOf(pad({ rounds: [] })).headline, 'No scores yet');
});

test('rounds can be added, corrected and removed', () => {
  const { rounds } = pad();
  assert.deepEqual(setRound(rounds, 2, [1, 1, 1]), [...rounds, [1, 1, 1]]);
  assert.deepEqual(setRound(rounds, 0, [1, 1, 1]), [[1, 1, 1], rounds[1]]);
  assert.deepEqual(removeRound(rounds, 0), [rounds[1]]);
});

test('typed points are whole numbers, or empty', () => {
  assert.equal(parsePoints('12', false), 12);
  assert.equal(parsePoints('12', true), -12);
  assert.ok(Object.is(parsePoints('0', true), 0));
  assert.equal(parsePoints(' ', true), null);
  for (const text of ['1.5', '-3', 'x', '1234567']) assert.equal(parsePoints(text, false), undefined, text);
});

test('renaming changes only that player', () => {
  assert.deepEqual(renamePlayer(pad(), '1', 'Ben').players, ['Ann', 'Ben', 'Cal']);
  assert.deepEqual(renamePlayer(game(), 'red', 'Ben').players, { blue: 'Ann', red: 'Ben' });
});

test('a report holds the corrected answer but no names', () => {
  const text = JSON.stringify(buildReport(game({ counted: 'board' }), 'AAAA'));
  assert.ok(!text.includes('Ann'));
  const report = parseReport(text);
  assert.equal(report.scores.blue, 3);
  assert.deepEqual(report.cards?.map((c) => c.cardId), ['3-circle', '1-square']);
  assert.equal(buildReport(game(), 'AAAA').cards, null);
  assert.throws(() => parseReport('{"kind":"other"}'), /not a score report/);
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
