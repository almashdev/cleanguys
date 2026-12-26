import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { COOKIE_COPY as site } from '@/features/track/cookie-copy';
import { COOKIE_COPY as app } from '../../../apps/cleanguys-native/src/cookie-copy';
import { CHAT } from '../../../apps/cleanguys-native/src/api/extras';
import { FLOWS } from '@/features/guide-me/flows';

// The phone app's site-wide widgets say what the website's say (REQ-094): the cookie notice, the live chat window and the
// elements Guide me points at.
const walk = (d: string): string[] => readdirSync(d).flatMap((n) => (n === 'node_modules' ? [] : statSync(join(d, n)).isDirectory() ? walk(join(d, n)) : [join(d, n)]));

describe('the app widgets match the site', () => {
  it('keeps the cookie notice words equal to the site banner', () => { expect(app).toEqual(site); });
  it('says what the kit chat widget says', () => {
    const kit = ['Widget.tsx', 'visitor-state.ts'].map((f) => readFileSync(`node_modules/@almash/kit/src/chat/${f}`, 'utf8')).join('\n');
    for (const k of ['placeholder', 'contactLabel', 'waiting', 'closed', 'unavailable', 'notSent', 'badContact', 'person', 'send'] as const) {
      expect(kit, k).toContain(CHAT[k]);
    }
    expect(kit).toContain('Chat with');
  });
  it('tags every element a Guide me step points at, in a native screen', () => {
    const code = walk('apps/cleanguys-native/src').filter((f) => /\.tsx$/.test(f)).map((f) => readFileSync(f, 'utf8')).join('\n');
    const names = new Set([...code.matchAll(/(?:name|guide)=(?:"([a-z0-9-]+)"|\{[^}]*?'([a-z0-9-]+)'[^}]*\})/g)].flatMap((m) => [m[1], m[2]]).filter(Boolean));
    const used = (c: unknown): string[] => (!c || typeof c !== 'object' ? [] : 'all' in c ? (c.all as unknown[]).flatMap(used) : 'any' in c ? (c.any as unknown[]).flatMap(used) : 'not' in c ? used(c.not) : 'route' in c ? [] : [Object.values(c)[0] as string]);
    const missing = FLOWS.flatMap((f) => f.steps.flatMap((s) => [...(s.target ? [s.target] : []), ...used(s.done), ...used(s.when)])).filter((t) => !names.has(t));
    expect([...new Set(missing)]).toEqual([]);
  });
});
