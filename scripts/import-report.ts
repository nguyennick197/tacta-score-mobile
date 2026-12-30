/**
 * Turns a report shared from the app into a test case:
 *   npm run import-report -- ~/Downloads/tacta-report-123.json dim-kitchen
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseReport } from '../lib/games/report.ts';

const [file, name] = process.argv.slice(2);
if (!file || !/^[\w-]+$/.test(name ?? '')) {
  console.error('Usage: npm run import-report -- <report.json> <name-with-dashes>');
  process.exit(1);
}

const folder = path.join(import.meta.dirname, '..', 'test', 'fixtures', 'reports');
const target = path.join(folder, name);
if (existsSync(`${target}.json`)) {
  console.error(`There already is a report called ${name}.`);
  process.exit(1);
}
const { photoBase64, scores, cards } = parseReport(readFileSync(file, 'utf8'));
mkdirSync(folder, { recursive: true });
writeFileSync(`${target}.png`, Buffer.from(photoBase64, 'base64'));
writeFileSync(`${target}.json`, `${JSON.stringify({ scores, cards }, null, 2)}\n`);
console.log(`Added test/fixtures/reports/${name}. Run "npm test" to see how the app does on it.`);
