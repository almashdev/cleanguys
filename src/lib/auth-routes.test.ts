import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SITE_ORIGIN } from '@/lib/site';
import { privateAuthUrl, serverFetch } from '@/lib/supabase/auth-fetch';
import { signInService } from '@/lib/supabase/service';

// REQ-112: which routes of the sign-in service (/auth/v1) the public can reach, and that this server does not need them.
const root = new URL('../../', import.meta.url).pathname;
const read = (p: string) => readFileSync(join(root, p), 'utf8');
const files = (d: string): string[] => readdirSync(join(root, d)).flatMap((f) => {
  if (f === 'node_modules') return [];
  const p = `${d}/${f}`;
  return statSync(join(root, p)).isDirectory() ? files(p) : /\.(tsx?|mjs|js)$/.test(f) && !/\.test\./.test(f) ? [p] : [];
});
const caddy = read('infra/site.caddy').replace(/^\s*#.*$/gm, '');
const rule = /@auth_open expression `([^`]+)`/.exec(caddy)?.[1] ?? '';
/** The rule as [methods, paths, more] per line of it. */
const lines = rule.split('||').map((l) => ({
  methods: [...(/method\(([^)]*)\)/.exec(l)?.[1] ?? '').matchAll(/'([A-Z]+)'/g)].map((m) => m[1]),
  paths: [...(/path\(([^)]*)\)/.exec(l)?.[1] ?? '').matchAll(/'\/auth\/v1([^']+)'/g)].map((m) => m[1]),
  text: l
}));
const open = lines.flatMap((l) => l.methods.flatMap((m) => l.paths.map((p) => `${m} ${p}`))).sort();

describe('the public routes of the sign-in service', () => {
  it('are exactly the ones named; every other one is a 404', () => {
    expect(caddy).not.toMatch(/handle(_path)? \/auth/);
    expect(caddy.match(/-auth:9999/g)).toHaveLength(1);
    expect(caddy).toMatch(/handle @auth_open \{\s*uri strip_prefix \/auth\/v1\s*reverse_proxy cleanguys-auth:9999\s*\}/);
    expect(caddy).toMatch(/handle \{\s*respond 404\s*\}/);
    expect(open).toEqual(['GET /health']);
    expect(rule).not.toMatch(/\*'/);
  });

  it('nothing in a browser or in the phone app calls the service', () => {
    expect(files('src').filter((p) => /createBrowserClient/.test(read(p)) || (/^\s*'use client'/.test(read(p)) && /@supabase\/|@\/lib\/supabase\//.test(read(p))))).toEqual([]);
    // the phone app asks this site's own API, never the service (its scripts folder holds a pretend service for screenshots)
    expect(files('apps').filter((p) => !p.includes('/scripts/') && /\/auth\/v1\b|@supabase\//.test(read(p)))).toEqual([]);
  });

  it('every client this server makes asks the service on the private network', () => {
    const server = files('src').filter((p) => /from '@supabase\//.test(read(p)));
    expect(server.length).toBeGreaterThan(2);
    for (const p of server) {
      const made = read(p).match(/\b(createServerClient|createSupabaseClient|createSupabase|createClient)\((?!\))/g)?.length ?? 0;
      expect(read(p).match(/global: \{ fetch: serverFetch \}/g)?.length ?? 0, p).toBe(made);
    }
  });
});

describe('the address the server asks', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  const pub = 'https://api.cleanguys.ca', site = 'https://cleanguys.ca';
  it('is the container on the private network, for the sign-in service only', () => {
    expect(privateAuthUrl(`${pub}/auth/v1/token?grant_type=password`, pub, 'cleanguys', site)).toBe('http://cleanguys-auth:9999/token?grant_type=password');
    expect(privateAuthUrl(`${pub}/auth/v1/admin/users/u1`, `${pub}/`, 'cleanguys', site)).toBe('http://cleanguys-auth:9999/admin/users/u1');
    for (const u of [`${pub}/rest/v1/jobs`, `${pub}/storage/v1/object/x`, 'https://other.example.test/auth/v1/token']) expect(privateAuthUrl(u, pub, 'cleanguys', site)).toBe(u);
  });
  it('stays the public one off the platform, or when the service is somewhere else', () => {
    const u = `${pub}/auth/v1/user`, else_ = 'https://project.example.test';
    expect(privateAuthUrl(u, pub, undefined, site)).toBe(u);
    expect(privateAuthUrl(u, undefined, 'cleanguys', site)).toBe(u);
    expect(privateAuthUrl(u, pub, 'bad host/', site)).toBe(u);
    expect(privateAuthUrl(`${else_}/auth/v1/user`, else_, 'cleanguys', site)).toBe(`${else_}/auth/v1/user`);
  });
  it('needs no setting on the platform: the api address of this site and the key the server wrote', () => {
    for (const k of ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_ANON_KEY', 'SUPABASE_ANON_KEY', 'ALMASH_BIZ']) vi.stubEnv(k, '');
    expect(signInService()).toBeNull();
    vi.stubEnv('SUPABASE_ANON_KEY', 'anon'); expect(signInService()).toBeNull();
    vi.stubEnv('ALMASH_BIZ', 'cleanguys');
    expect(signInService()).toEqual({ url: `https://api.${new URL(SITE_ORIGIN).host}`, key: 'anon' });
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'http://127.0.0.1:3194/'); vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'other');
    expect(signInService()).toEqual({ url: 'http://127.0.0.1:3194', key: 'other' });
  });
  it('is used by the sign-in library itself', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', pub); vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'anon'); vi.stubEnv('ALMASH_BIZ', 'cleanguys');
    const seen: string[] = [];
    vi.stubGlobal('fetch', async (u: string) => { seen.push(String(u)); return Response.json({ error_code: 'invalid_credentials', msg: 'no' }, { status: 400 }); });
    const { createClient } = await import('@supabase/supabase-js');
    const s = createClient(pub, 'anon', { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: serverFetch } });
    await s.auth.signInWithPassword({ email: 'dana@example.test', password: 'not-the-one' });
    await s.from('jobs').select('id');
    expect(seen[0]).toBe('http://cleanguys-auth:9999/token?grant_type=password');
    expect(seen[1]).toMatch(/^https:\/\/api\.cleanguys\.ca\/rest\/v1\/jobs/);
  });
});
