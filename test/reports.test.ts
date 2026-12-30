import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { scoreBoard } from '../lib/board/layout.ts';
import type { Expected } from '../lib/games/report.ts';
import { recognizeCards, toBoardLayout } from '../lib/recognize/recognize.ts';
import { scoreDots } from '../lib/vision/colors.ts';
import { detectDots } from '../lib/vision/detectDots.ts';
import { load } from './helpers.ts';

// Photos that users reported, added with `npm run import-report`.
const folder = path.join(import.meta.dirname, 'fixtures', 'reports');
const names = existsSync(folder)
  ? readdirSync(folder).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5))
  : [];

const describe = (cards: NonNullable<Expected['cards']>) =>
  cards.map((c) => `${c.color ?? 'white'} ${c.cardId}${c.flipped ? ' flipped' : ''}`).sort();

for (const name of names) {
  test(`report ${name}`, () => {
    const expected: Expected = JSON.parse(readFileSync(path.join(folder, `${name}.json`), 'utf8'));
    const img = load(`reports/${name}.png`);
    const dots = detectDots(img);
    assert.deepEqual(scoreDots(dots), expected.scores, 'dots in the photo');
    if (!expected.cards) return;
    const cards = recognizeCards(img, dots);
    assert.deepEqual(describe(cards), describe(expected.cards), 'cards');
    assert.deepEqual(scoreBoard(toBoardLayout(cards)), expected.scores, 'rebuilt board');
  });
}
