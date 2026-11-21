import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Go-live rule: no public value (bot-check site key, sign-in service address and key, payment publishable key) is fixed when
// the image is built. The image is built once in CI with no keys, so a value the compiler inlines would be empty on the
// server. A public value is read by name at run time (rt('NAME'), public-env) when the page is drawn.
const files = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(p) && !/\.test\./.test(p) ? [p] : []; });
describe('public values are read at run time', () => {
  it('no source file names process.env.NEXT_PUBLIC_ with a dot (the compiler would inline it at build)', () => {
    const hits = files('src').filter((f) => /process\.env\.NEXT_PUBLIC_/.test(readFileSync(f, 'utf8').split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')));
    expect(hits).toEqual([]);
  });
  it('the bot-check widget gets its key from the page, never from a build constant', () => {
    const w = files('src').filter((f) => /turnstile/i.test(f));
    expect(w.length).toBeGreaterThan(0);
    for (const f of w) expect(readFileSync(f, 'utf8')).not.toMatch(/process\.env\.(NEXT_PUBLIC_)?TURNSTILE/);
  });
});
