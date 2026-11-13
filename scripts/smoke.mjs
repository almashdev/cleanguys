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
check('a missing page answers 404', (await get('/nope-not-here')).status === 404);
check('the staff portal sends a visitor to sign-in', (await get('/staff')).status === 307);
check('sign-in is noindex', /noindex/.test((await get('/sign-in')).headers.get('x-robots-tag') ?? ''));
check('the tick refuses a call with no secret', (await get('/api/jobs/tick', { method: 'POST' })).status === 404);
check('a cross-site form post is refused', (await get('/api/contact', { method: 'POST', headers: { origin: 'https://evil.example.test', 'content-type': 'application/json' }, body: '{}' })).status === 403);
{
  // the public host differs from the server's listen address in production: the guard must go by the Host header
  const same = await get('/api/contact', { method: 'POST', headers: { 'x-forwarded-host': 'cleanguys.example.test', origin: 'https://cleanguys.example.test', 'content-type': 'application/json' }, body: JSON.stringify({ email: 'smoke@example.test', message: 'Smoke check message' }) });
  check('a same-site form post is accepted under the public host name', same.status === 200, String(same.status));
  const www = await get('/api/contact', { method: 'POST', headers: { 'x-forwarded-host': 'cleanguys.example.test', origin: 'https://other.example.test', 'content-type': 'application/json' }, body: '{}' });
  check('another site posting under the public host name is refused', www.status === 403, String(www.status));
}
check('/internal is 404 for a request that came through the public proxy', (await get('/internal/v1/health', { headers: { 'cf-connecting-ip': '203.0.113.9' } })).status === 404);
check('/internal refuses an unsigned request', (await get('/internal/v1/health')).status === 401);
check('the image optimizer path is closed', (await get('/_next/image?url=%2Fx.png&w=64&q=75')).status === 404);
if (process.env.TICK_SECRET) {
  const t = await get('/api/jobs/tick', { method: 'POST', headers: { authorization: `Bearer ${process.env.TICK_SECRET}` } });
  check('the tick runs with the secret', t.status === 200, String(t.status));
}
if (problems.length) { console.log(`\nSMOKE FAILED: ${problems.length}`); process.exit(1); }
console.log('\nSMOKE PASSED');
