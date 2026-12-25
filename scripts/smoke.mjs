#!/usr/bin/env node
// Smoke check of a running build: health and schema marker, the security headers, the tick gate, key pages.
//   node scripts/smoke.mjs http://127.0.0.1:3103
const base = (process.argv[2] ?? 'http://127.0.0.1:3103').replace(/\/$/, '');
const problems = [];
const check = (name, ok, detail = '') => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : `  (${detail})`}`); if (!ok) problems.push(name); };
const get = (path, init) => fetch(base + path, { redirect: 'manual', ...init });

const health = await get('/api/health');
const h = await health.json();
check('/api/health answers 200', health.status === 200, String(health.status));
check('schema equals db_schema', h.schema === h.db_schema && /^\d{4}$/.test(h.schema), JSON.stringify(h));
check('/healthz answers', (await get('/healthz')).status === 200);
for (const path of ['/', '/services', '/quote', '/sign-in', '/robots.txt', '/sitemap.xml', '/llms.txt', '/api/health', '/nope-not-here']) {
  const r = await get(path);
  check(`${path} carries x-almash-schema`, r.headers.get('x-almash-schema') === h.schema, r.headers.get('x-almash-schema') ?? 'none');
}
const home = await get('/');
check('home has a nonce content security policy', /script-src 'self' 'nonce-/.test(home.headers.get('content-security-policy') ?? ''));
check('home refuses framing', home.headers.get('x-frame-options') === 'DENY');
check('the share image is a PNG (REQ-090)', (await get('/og?title=Test')).headers.get('content-type') === 'image/png');
check('a missing page answers 404', (await get('/nope-not-here')).status === 404);
// no soft 404s and no meta-refresh redirects (docs/almash-port/design-rules-reels.md, HTTP status): never loosen these
for (const path of ['/services/no-such-service', '/locations/atlantis', '/blog/no-such-post-here']) {
  const r = await get(path);
  check(`missing ${path} answers a real 404`, r.status === 404 && !/http-equiv="refresh"/.test(await r.text()), String(r.status));
}
{ const r = await get('/locations'); check('a moved address is a real 308 with its Location', r.status === 308 && (r.headers.get('location') ?? '').endsWith('/services'), `${r.status} ${r.headers.get('location')}`); }
check('the staff portal sends a visitor to sign-in', (await get('/staff')).status === 307);
check('sign-in is noindex', /noindex/.test((await get('/sign-in')).headers.get('x-robots-tag') ?? ''));
check('the tick refuses a call with no secret', (await get('/api/jobs/tick', { method: 'POST' })).status === 404);
check('a cross-site form post is refused', (await get('/api/contact', { method: 'POST', headers: { origin: 'https://evil.example.test', 'content-type': 'application/json' }, body: '{}' })).status === 403);
{
  // the public host differs from the server's listen address in production: the guard must go by the Host header
  const same = await get('/api/contact', { method: 'POST', headers: { 'x-forwarded-host': 'cleanguys.example.test', origin: 'https://cleanguys.example.test', 'user-agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140.0.0.0 Safari/537.36', 'accept-language': 'en-CA', 'content-type': 'application/json' }, body: JSON.stringify({ email: 'smoke@example.test', message: 'Smoke check message' }) });
  check('a same-site form post is accepted under the public host name', same.status === 200, String(same.status));
  const www = await get('/api/contact', { method: 'POST', headers: { 'x-forwarded-host': 'cleanguys.example.test', origin: 'https://other.example.test', 'content-type': 'application/json' }, body: '{}' });
  check('another site posting under the public host name is refused', www.status === 403, String(www.status));
}
// R2: the private client pages answer 404 to a link that is not one, and are never indexed; the webhook fails closed
for (const path of ['/q/00000000-0000-0000-0000-000000000000', '/invoice/00000000-0000-0000-0000-000000000000', '/pay/not-a-link', '/sign/not-a-link']) {
  const r = await get(path);
  check(`${path.split('/')[1]} with an unknown link answers 404`, r.status === 404, String(r.status));
  check(`${path.split('/')[1]} is noindex`, /noindex/.test(r.headers.get('x-robots-tag') ?? ''));
}
check('the payment webhook refuses an unsigned event', (await get('/api/webhooks/stripe', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"id":"evt_x","type":"payment_intent.succeeded"}' })).status === 400);
check('the account sends a visitor to sign in', [307, 308].includes((await get('/account', { redirect: 'manual' })).status));
check('/internal is 404 for a request that came through the public proxy', (await get('/internal/v1/health', { headers: { 'cf-connecting-ip': '203.0.113.9' } })).status === 404);
check('/internal refuses an unsigned request', (await get('/internal/v1/health')).status === 401);
check('the image optimizer path is closed', (await get('/_next/image?url=%2Fx.png&w=64&q=75')).status === 404);
if (process.env.TICK_SECRET) {
  const t = await get('/api/jobs/tick', { method: 'POST', headers: { authorization: `Bearer ${process.env.TICK_SECRET}` } });
  check('the tick runs with the secret', t.status === 200, String(t.status));
}
{
  // partner sites: a host that is no live site shows nothing, CleanGuys' own pages never open on it, no certificate for it
  const other = { headers: { 'x-forwarded-host': 'nobody.partners.example.test' } };
  check('an unknown partner host answers 404', (await get('/', other)).status === 404);
  check('the staff portal is not on a partner host', (await get('/staff', other)).status === 404);
  check('health still answers on any host', (await get('/api/health', other)).status === 200);
  check('/wl is never reached directly', (await get('/wl')).status === 404);
  check('no certificate for an unknown host', (await get('/internal/tls-allowed?domain=nobody.partners.example.test')).status === 404);
}
{
  // release 4 (0050): the drawn hero mark, the pause control, the route progress bar, and public values read at run time
  const html = await (await get('/')).text();
  check('home carries the drawn hero mark', html.includes('data-testid="hero-mark"'));
  check('home carries the pause control', html.includes('data-testid="motion-pause"'));
  check('home carries the run-time public values', html.includes('name="cg-env"'));
  check('the restore page sends a visitor to sign-in', (await get('/staff-restore')).status === 307);
  for (const path of ['/staff/disputes', '/staff/listings', '/staff/data-checks', '/admin/staff-access']) check(`${path} sends a visitor to sign-in`, (await get(path)).status === 307);
}
if (problems.length) { console.log(`\nSMOKE FAILED: ${problems.length}`); process.exit(1); }
console.log('\nSMOKE PASSED');
