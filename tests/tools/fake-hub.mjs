#!/usr/bin/env -S node --experimental-strip-types --no-warnings
// The kit's fake hub for local and CI runs, plus the two things the checks need around it:
//   GET  /api/careers/roles     the central careers feed in the fixed contract (one CleanGuys role, one of another business)
//   POST /__staff {role}        who signs in next (admin, sales, dispatch, finance)
//   GET  /__actors              actor tokens for the contract test (a role that may read money, one that may not)
//   GET  /auth/v1/user          the client sign-in service: a token test-client.<email> is that client, confirmed
// Everything else goes to the kit FakeHub (JWKS, authorize, exchange, check). Never used in production.
import { createServer, request } from 'node:http';
import { FakeHub } from '@almash/kit/src/sso/fake-hub.ts';

const PORT = Number(process.env.FAKE_HUB_PORT ?? 3193);
const APP = process.env.APP_URL ?? 'http://localhost:3103';
const ID = { admin: '11111111-1111-4111-8111-111111111111', sales: '22222222-2222-4222-8222-222222222222', dispatch: '33333333-3333-4333-8333-333333333333', finance: '44444444-4444-4444-8444-444444444444' };
const staffOf = (role) => ({ id: ID[role], email: `${role}@example.test`, name: `${role[0].toUpperCase()}${role.slice(1)} Tester`, role });
const hub = await FakeHub.create('hub-test-1', process.env.HUB_ISSUER ?? 'https://hub.almash.ca');
let inner = await hub.listen({ staff: staffOf('admin'), redirects: { cleanguys: `${APP}/sso/callback` } });
const ROLES = { updated_at: '2026-11-13T00:00:00Z', roles: [
  { id: 'crew-member', title: 'Crew Member', business: 'cleanguys', type: 'Full time', location: 'Greater Toronto Area', summary: 'Exterior property work across the GTA with a small crew.', apply_url: 'https://almash.ca/careers/crew-member/apply' },
  { id: 'other-role', title: 'Other Role', business: 'another-business', type: 'Contract', location: 'Remote', summary: 'Not ours.', apply_url: 'https://almash.ca/careers/other-role/apply' }
] };
const json = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
createServer(async (req, res) => {
  const u = new URL(req.url ?? '/', 'http://hub.test');
  if (u.pathname === '/api/careers/roles') return json(res, 200, { ...ROLES, roles: ROLES.roles.filter((r) => !u.searchParams.get('business') || r.business === u.searchParams.get('business')) });
  if (u.pathname === '/auth/v1/user') {
    const email = /^Bearer test-client\.([A-Za-z0-9_-]+)$/.exec(req.headers.authorization ?? '')?.[1];
    if (!email) return json(res, 401, { code: 401, msg: 'no session' });
    const at = '2026-01-01T00:00:00Z';
    return json(res, 200, { id: '55555555-5555-4555-8555-555555555555', aud: 'authenticated', role: 'authenticated', email: Buffer.from(email, 'base64url').toString(), email_confirmed_at: at, created_at: at, app_metadata: {}, user_metadata: {} });
  }
  if (u.pathname === '/__actors') return json(res, 200, { money: await hub.actor({ aud: 'cleanguys', staffId: ID.admin, role: 'admin' }), noMoney: await hub.actor({ aud: 'cleanguys', staffId: ID.sales, role: 'sales' }) });
  if (u.pathname === '/__staff' && req.method === 'POST') {
    let raw = ''; for await (const c of req) raw += c;
    const role = JSON.parse(raw || '{}').role;
    if (!ID[role]) return json(res, 400, { error: 'unknown role' });
    await inner.close();
    inner = await hub.listen({ staff: staffOf(role), redirects: { cleanguys: `${APP}/sso/callback` } });
    return json(res, 200, { role });
  }
  const t = new URL(inner.url);
  const p = request({ host: t.hostname, port: t.port, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res); });
  p.on('error', () => json(res, 502, { error: 'fake hub' }));
  req.pipe(p);
}).listen(PORT, '127.0.0.1', () => console.log(`fake hub on http://127.0.0.1:${PORT}`));
