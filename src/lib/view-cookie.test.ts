import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { proxy } from '@/proxy';
import { LOOKING, lookRefuses } from './view-cookie';

// While an Admin looks at an account nothing is written. This walks every route, page and action file: a new one has to be decided here.
const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? files(join(dir, f.name)) : [join(dir, f.name)]));
const url = (f: string) => '/' + f.replace(/^src\/app\//, '').replace(/\/?(route\.ts|page\.tsx)$/, '').split('/').filter((s) => !/^\(.*\)$/.test(s)).map((s) => s.replace(/^\[.*\]$/, 'x')).join('/');
const app = files('src/app'), all = files('src').filter((f) => /\.tsx?$/.test(f) && !/\.test\./.test(f));
const routes = app.filter((f) => f.endsWith('route.ts')).map((f) => ({ path: url(f), text: readFileSync(f, 'utf8') }));
const team = (p: string) => /^\/(staff|admin|sso|staff-restore|api\/staff)(\/|$)/.test(p);

// not this browser's cookie: each checks its own key or signature
const MACHINE = ['/api/agent', '/api/jobs/tick', '/api/m/v1/x', '/api/webhooks/airwallex', '/api/webhooks/mail', '/api/webhooks/ses', '/api/webhooks/stripe', '/internal/tls-allowed', '/internal/v1/x'];
// opening these writes, so a look does not open them
const GET_WRITES = ['/account/almash/callback', '/account/almash/start', '/api/unsubscribe', '/investor/in/x', '/subcontractor/payouts/return'];
// opening these reads and no more (a count for a rate limit aside)
const GET_READS = ['/.well-known/apple-app-site-association', '/.well-known/assetlinks.json', '/account/documents/x', '/account/papers/x/x', '/api/address', '/api/bug-report', '/api/checkout/job', '/api/document/x', '/api/games', '/api/guide-me', '/api/health',
  '/api/job-ics/x', '/api/live', '/api/search/index', '/api/site-verification/x', '/api/wl/logo', '/healthz', '/indexnow.txt', '/investor/documents/x', '/investor/file/x', '/invoice/x/pdf', '/llms.txt', '/my-request/x/photo/x', '/og', '/robots.txt',
  '/sitemap-grid.xml', '/sitemap.xml', '/sitemaps/x', '/subcontractor/files/x', '/subcontractor/statements/x/pdf', '/wl/robots.txt', '/wl/sitemap.xml'];
// actions of the team's own pages, and actions a client, a crew company, a partner or a visitor presses
const TEAM_ACTIONS = ['admin-desk', 'agents', 'alert-seen', 'client-desk', 'company-documents', 'heal', 'investor', 'learn/actions', 'merge', 'money', 'referrals', 'staff', 'subs-staff', 'view-as', 'whats-new'];
const OWN_ACTIONS = ['client', 'client-login', 'client-more', 'crew', 'partner', 'refer', 'review', 'sub'];

describe('a look at an account writes nothing from the site', () => {
  it('every route that takes more than a GET is refused, the team and the machines aside', () => {
    const open = routes.filter((r) => /export (const|async function|function) (POST|PUT|PATCH|DELETE)\b|export \{[^}]*\b(POST|PUT|PATCH|DELETE)\b/.test(r.text) && !lookRefuses('POST', r.path, null) && !team(r.path)).map((r) => r.path);
    expect(open.filter((p) => !MACHINE.includes(p))).toEqual([]);
  });
  it('every GET route is decided, and the ones that write are refused', () => {
    const gets = routes.filter((r) => /export (const|async function|function) GET\b|export \{[^}]*\bGET\b/.test(r.text) && !team(r.path) && !MACHINE.includes(r.path)).map((r) => r.path).sort();
    expect(gets).toEqual([...GET_WRITES, ...GET_READS].sort());
    expect(gets.filter((p) => lookRefuses('GET', p, null))).toEqual(GET_WRITES);
  });
  it('an action is refused on every page that is not the team\'s', () => {
    const pages = app.filter((f) => f.endsWith('page.tsx')).map(url);
    expect(pages.length).toBeGreaterThan(50);
    expect(pages.filter((p) => lookRefuses('POST', p, `https://cleanguys.ca/staff`) === team(p))).toEqual([]);
  });
  it('every action file is on one side, and no page of the team uses a client\'s or a company\'s action', () => {
    const name = (f: string) => f.replace(/^src\/(server\/actions|features)\//, '').replace(/\.ts$/, '');
    const actions = all.filter((f) => /^['"]use server['"]/m.test(readFileSync(f, 'utf8')));
    expect(actions.map(name).sort()).toEqual([...TEAM_ACTIONS, ...OWN_ACTIONS].sort());
    const own = new RegExp(`from '@/server/actions/(${OWN_ACTIONS.join('|')})'`);
    expect(all.filter((f) => /^src\/(app\/(staff|admin)|features\/(staff|admin))\//.test(f) && own.test(readFileSync(f, 'utf8')))).toEqual([]);
  });
  it('a route that both sides use goes with the page it is called from', () => {
    for (const p of ['/api/guide-me', '/api/bug-report', '/api/client-error', '/api/uploads/job-photo']) {
      expect(lookRefuses('POST', p, 'https://cleanguys.ca/staff/jobs')).toBe(false); expect(lookRefuses('POST', p, 'https://cleanguys.ca/account')).toBe(true); expect(lookRefuses('POST', p, 'nonsense')).toBe(true);
    }
  });
  it('the proxy answers in plain words, and only while the cookie is there', async () => {
    const ask = (path: string, method: string, cookie?: string) => proxy(new NextRequest(`https://cleanguys.ca${path}`, { method, headers: { host: 'cleanguys.ca', origin: 'https://cleanguys.ca', 'user-agent': 'Mozilla/5.0 (Macintosh) Chrome/130 Safari/537.36', ...(cookie ? { cookie } : {}) } }));
    const on = '__Host-cg_view=x';
    const page = await ask('/subcontractor/onboarding', 'POST', on);
    expect([page.status, page.headers.get('content-type'), await page.text()]).toEqual([403, 'text/plain', LOOKING]);
    expect(await (await ask('/api/guide-me?as=client', 'POST', on)).json()).toMatchObject({ ok: false, message: LOOKING });
    expect((await ask('/subcontractor/payouts/return', 'GET', on)).status).toBe(403);
    for (const [p, m, c] of [['/subcontractor/onboarding', 'POST', undefined], ['/subcontractor', 'GET', on], ['/staff/view-as', 'GET', on], ['/staff/jobs', 'POST', on]] as const) expect((await ask(p, m, c)).status, p).toBe(200);
  });
});
