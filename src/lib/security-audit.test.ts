import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { clientIpFrom, normEmail, passwordTooLong, rateAddress, verifiedEmail } from './identity';
import { readCrewEmail, readSignIn } from '../features/mobile/contract';
import { renderEmail, TEMPLATES } from '../emails/templates';
import type { Brand } from '../emails/theme';

// The code checks of the security audit (docs/security/audit-2026-11.md, checklist docs/almash-port/security-checklist-reel.md).
// The database checks are db/tests/28_security_audit.sql.
const root = new URL('../../', import.meta.url).pathname;
const read = (p: string) => readFileSync(join(root, p), 'utf8');
function files(dir: string, ext: RegExp, out: string[] = []): string[] {
  for (const f of readdirSync(join(root, dir))) { const p = `${dir}/${f}`; if (statSync(join(root, p)).isDirectory()) files(p, ext, out); else if (ext.test(f)) out.push(p); }
  return out;
}
const CODE = [...files('src', /\.tsx?$/), ...files('apps/cleanguys-native/src', /\.tsx?$/)].filter((f) => !/\.test\.tsx?$/.test(f));

describe('security audit', () => {
  it('11: only the front door\'s client address headers are believed, never X-Forwarded-For', () => {
    const h = (o: Record<string, string>) => (n: string) => o[n] ?? null;
    expect(clientIpFrom(h({ 'x-forwarded-for': '1.2.3.4' }))).toBeNull();
    expect(clientIpFrom(h({ 'x-forwarded-for': '1.2.3.4', 'x-real-ip': '203.0.113.9' }))).toBe('203.0.113.9');
    expect(clientIpFrom(h({ 'cf-connecting-ip': '198.51.100.7', 'x-real-ip': '203.0.113.9' }))).toBe('198.51.100.7');
    expect(clientIpFrom(h({ 'cf-connecting-ip': 'not an address', 'x-real-ip': '2001:db8::1' }))).toBe('2001:db8::1');
    for (const f of CODE) expect(read(f), f).not.toMatch(/x-forwarded-for/i);
    const caddy = read('infra/site.caddy');
    expect(caddy).toMatch(/request_header @cg_not_cloudflare -CF-Connecting-IP/);
    expect(caddy).toMatch(/request_header X-Real-IP \{remote_host\}/);
    expect(caddy).toMatch(/request_header X-Forwarded-Host \{host\}/);
    expect(caddy.match(/import cg_client_ip/g)?.length).toBe(2);   // the site and the sign-in service (partner sites have no catch-all block, see SHARED_TODO)
  });

  it('rate limits never fail open on the live site: a request without a vouched-for address shares one bucket', () => {
    expect(rateAddress(null, true)).toBe('0.0.0.0');
    expect(rateAddress('203.0.113.9', true)).toBe('203.0.113.9');
    // one IPv6 caller has a whole /64 of addresses
    for (const ip of ['2001:db8:1:2:aaaa::1', '2001:0DB8:0001:0002:bbbb:cccc:dddd:eeee']) expect(rateAddress(ip, true)).toBe('2001:db8:1:2::/64');
    expect(rateAddress('2001:db8::7', true)).toBe('2001:db8:0:0::/64');
    expect(rateAddress(null, false)).toBeNull();   // a local or CI run has no front door
    expect(read('src/server/request.ts')).toMatch(/rateAddress\(clientIp\(/);
  });

  it('4: a sign-in whose email the service never confirmed reaches nobody\'s account', () => {
    expect(verifiedEmail({ email: 'client-1@example.test' })).toBeNull();
    expect(verifiedEmail({ email: 'client-1@example.test', email_confirmed_at: null })).toBeNull();
    expect(verifiedEmail({ email: 'Client-1@Example.test', email_confirmed_at: '2026-11-20T10:00:00Z' })).toBe('client-1@example.test');
    expect(verifiedEmail(null)).toBeNull();
    // every path that turns a sign-in into an email uses the one check
    for (const f of ['src/server/client.ts', 'src/server/legacy-portal.ts', 'src/lib/supabase/token.ts']) expect(read(f), f).toMatch(/verifiedEmail\(/);
    // the app's routes ask token.ts, never the sign-in service themselves
    for (const f of ['src/app/api/m/v1/[...path]/route.ts', 'src/features/mobile/slices/voice.ts']) { expect(read(f), f).toMatch(/clientOf\(/); expect(read(f), f).not.toMatch(/auth\.getUser\(/); }
    for (const f of CODE) expect(read(f), f).not.toMatch(/user\.email\.toLowerCase\(\)|user\.email!\)/);
  });

  it('20 and 2: one way to read an email; look-alikes and over-long addresses are refused', () => {
    expect(normEmail(' Dana@Example.TEST ')).toBe('dana@example.test');
    expect(normEmail('ｄana@example.test')).toBe('dana@example.test');   // fullwidth d folds to d
    expect(normEmail('dаna@example.test')).toBe('');                      // Cyrillic a is refused
    expect(normEmail('Kate@example.test')).toBe('kate@example.test');     // Kelvin sign folds to k, as everywhere else
    expect(normEmail(`${'a'.repeat(250)}@example.test`)).toBe('');
    expect(readCrewEmail({ email: 'crеw@example.test' })).toBeNull();
    expect(readSignIn({ email: 'dаna@example.test', password: 'x' }).ok).toBe(false);
  });

  it('2: a password past bcrypt\'s 72 bytes is refused, counted in bytes', () => {
    expect(passwordTooLong('x'.repeat(72))).toBe(false);
    expect(passwordTooLong('x'.repeat(73))).toBe(true);
    expect(passwordTooLong('é'.repeat(37))).toBe(true);   // 74 bytes in 37 characters
    expect(readSignIn({ email: 'a@example.test', password: 'x'.repeat(73) }).ok).toBe(false);
    expect(readSignIn({ email: 'a@example.test', password: 'x'.repeat(72) }).ok).toBe(true);
  });

  it('3: there is no SAML anywhere (staff sign in through the hub with signed EdDSA tokens)', () => {
    for (const f of CODE) expect(read(f), f).not.toMatch(/saml/i);
  });

  it('7: no regex can backtrack catastrophically (no nested unbounded quantifiers)', () => {
    const literal = /\/((?:\\.|\[(?:\\.|[^\]\\])*\]|[^/\\\n])+)\/[dgimsuyv]*/g;
    const nested = /\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)[+*{]/;
    const bad: string[] = [];
    for (const f of CODE) for (const m of read(f).matchAll(literal)) if (nested.test(m[1]!)) bad.push(`${f}: /${m[1]}/`);
    expect(bad).toEqual([]);
  });

  it('13: tokens, codes and links come from the cryptographic generator; Math.random only draws animations', () => {
    const allowed = /^src\/(features\/games\/|components\/ui\/sidebar\.tsx$)/;   // dice, wheel and card animations, a skeleton width; prizes are drawn by the database
    for (const f of CODE) if (!allowed.test(f)) expect(read(f), f).not.toMatch(/Math\.random/);
    expect(read('src/server/sub.ts')).toMatch(/randomToken\(32\)/);
  });

  it('14: shared secrets are compared in constant time', () => {
    expect(read('src/app/api/jobs/tick/route.ts')).toMatch(/timingSafeEqual/);
    for (const f of CODE) expect(read(f), f).not.toMatch(/(secret|signature|token)[A-Za-z]*\s*===\s*(req|request|header|h)\b/i);
  });

  it('15: no custom cipher (so no CBC and no padding oracle)', () => {
    for (const f of CODE) expect(read(f), f).not.toMatch(/createCipheriv|createDecipheriv|aes-\d+-cbc/i);
  });

  it('17: no code is built from text at run time, and every email escapes what a person typed', () => {
    for (const f of CODE) expect(read(f), f).not.toMatch(/\beval\(|new Function\(/);
    const brand: Brand = { name: 'CleanGuys', origin: 'https://cleanguys.ca', phone: '+15550100100', email: 'hello@example.test', legalName: '', address: '', tagline: '' };
    const evil = '<img src=x onerror="alert(1)">';
    const vars = new Proxy({} as Record<string, string>, { get: (_t, k) => (typeof k === 'string' && /url|link/.test(k) ? 'javascript:alert(1)' : evil), has: () => true });
    for (const code of Object.keys(TEMPLATES)) {
      const m = renderEmail(code, vars, brand);
      if (!m) continue;
      expect(m.html, code).not.toContain('<img src=x');
      expect(m.html, code).not.toMatch(/href="javascript:/i);
    }
  });

  it('18 and 19: no XML parser and no WebSocket server (live updates are polled with the session)', () => {
    const pkg = JSON.parse(read('package.json')) as { dependencies: Record<string, string> };
    for (const d of Object.keys(pkg.dependencies)) expect(d, d).not.toMatch(/xml|sax|^ws$|socket\.io/i);
    for (const f of CODE) expect(read(f), f).not.toMatch(/DOMParser|XMLParser|new WebSocket|WebSocketServer|\.channel\(/);
  });

  it('1 and 9: the front door is Caddy with one proxy chain, and the image is a current Node 22', () => {
    expect(read('infra/Dockerfile')).toMatch(/FROM node:22-bookworm-slim/);
    expect(read('infra/site.caddy')).toMatch(/request_header X-Forwarded-Host \{host\}/);
  });
});
