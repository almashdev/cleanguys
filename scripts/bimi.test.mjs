import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

// almash REQ-009: the mark inboxes show beside CleanGuys mail (BIMI) is the house and heart logo as SVG Tiny PS:
// version 1.2, baseProfile tiny-ps, a title, a square viewBox, a solid background, and nothing active or external.
const svg = readFileSync(new URL('../public/bimi.svg', import.meta.url), 'utf8');
test('the BIMI logo is SVG Tiny PS', () => {
  assert.match(svg, /version="1\.2"/);
  assert.match(svg, /baseProfile="tiny-ps"/);
  assert.match(svg, /<title>CleanGuys<\/title>/);
  const vb = /viewBox="0 0 (\d+) (\d+)"/.exec(svg);
  assert.ok(vb && vb[1] === vb[2], 'square viewBox');
  assert.match(svg, /<rect width="\d+" height="\d+" fill="#[0-9a-f]{6}"\/>/, 'a solid background');
  assert.match(svg, /fill="#019a97"/, 'the brand teal');
  assert.doesNotMatch(svg, /<(script|image|style|a|foreignObject|animate|set|use)\b|\son[a-z]+=|href=|url\(|<!ENTITY/i);
  assert.ok(Buffer.byteLength(svg) < 32 * 1024, 'under 32 KB');
});
