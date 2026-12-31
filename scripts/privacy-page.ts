/** Writes the privacy policy as a web page: npm run privacy */
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { PRIVACY, SUPPORT_EMAIL } from '../lib/privacy.ts';

const escape = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const paragraph = (text: string) =>
  `<p>${escape(text).replace(SUPPORT_EMAIL, `<a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>`)}</p>`;

const page = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Sore Winner privacy policy</title>
<style>
body { margin: 0; background: #fff; color: #3a2358; font: 17px/1.6 Rockwell, "Roboto Slab", Georgia, serif; }
header { background: #cdbceb; }
header > div, main { max-width: 640px; margin: 0 auto; padding: 32px 20px; }
h1 { margin: 0; font-size: 34px; line-height: 1.2; }
h2 { margin: 32px 0 8px; font-size: 21px; }
p { margin: 0 0 12px; }
header p { margin: 8px 0 0; }
a { color: inherit; }
</style>
</head>
<body>
<header><div>
<h1>Sore Winner privacy policy</h1>
<p>Last updated ${PRIVACY.updated}</p>
</div></header>
<main>
${paragraph(PRIVACY.summary)}
${PRIVACY.sections.map(({ title, text }) => `<h2>${escape(title)}</h2>\n${text.map(paragraph).join('\n')}`).join('\n')}
</main>
</body>
</html>
`;
const folder = path.join(import.meta.dirname, '..', 'docs');
mkdirSync(folder, { recursive: true });
writeFileSync(path.join(folder, 'privacy.html'), page);
console.log('Wrote docs/privacy.html');
