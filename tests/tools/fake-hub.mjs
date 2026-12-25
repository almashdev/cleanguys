#!/usr/bin/env -S node --experimental-strip-types --no-warnings
// The kit's fake hub for local and CI runs, plus the two things the checks need around it:
//   GET  /api/careers/roles     the central careers feed in the fixed contract (one CleanGuys role, one of another business)
//   POST /__staff {role}        who signs in next (admin, sales, dispatch, finance)
//   POST /__customer {email, sub?} or {refusal}  the client who presses "Continue with your Almash account" next (REQ-114)
//   GET  /__actors              actor tokens for the contract test (a role that may read money, one that may not)
// Everything else goes to the kit FakeHub (JWKS, authorize, exchange, check). Never used in production.
import { createServer, request } from 'node:http';
import { randomUUID } from 'node:crypto';
import { FakeHub } from '@almash/kit/src/sso/fake-hub.ts';

const PORT = Number(process.env.FAKE_HUB_PORT ?? 3193);
const APP = process.env.APP_URL ?? 'http://localhost:3103';
const ID = { admin: '11111111-1111-4111-8111-111111111111', sales: '22222222-2222-4222-8222-222222222222', dispatch: '33333333-3333-4333-8333-333333333333', finance: '44444444-4444-4444-8444-444444444444' };
const staffOf = (role) => ({ id: ID[role], email: `${role}@example.test`, name: `${role[0].toUpperCase()}${role.slice(1)} Tester`, role });
const hub = await FakeHub.create('hub-test-1', process.env.HUB_ISSUER ?? 'https://hub.almash.ca');
let role = 'admin', who = {};
const start = () => hub.listen({ staff: staffOf(role), redirects: { cleanguys: `${APP}/sso/callback` }, customerRedirects: { cleanguys: `${APP}/account/almash/callback` }, ...who });
let inner = await start();
const ROLES = { updated_at: '2026-11-13T00:00:00Z', roles: [
  { id: 'crew-member', title: 'Crew Member', business: 'cleanguys', type: 'Full time', location: 'Greater Toronto Area', summary: 'Exterior property work across the GTA with a small crew.', apply_url: 'https://almash.ca/careers/crew-member/apply' },
  { id: 'other-role', title: 'Other Role', business: 'another-business', type: 'Contract', location: 'Remote', summary: 'Not ours.', apply_url: 'https://almash.ca/careers/other-role/apply' }
] };
const json = (res, status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
createServer(async (req, res) => {
  const u = new URL(req.url ?? '/', 'http://hub.test');
  if (u.pathname === '/api/careers/roles') return json(res, 200, { ...ROLES, roles: ROLES.roles.filter((r) => !u.searchParams.get('business') || r.business === u.searchParams.get('business')) });
  if (u.pathname === '/__actors') return json(res, 200, { money: await hub.actor({ aud: 'cleanguys', staffId: ID.admin, role: 'admin' }), noMoney: await hub.actor({ aud: 'cleanguys', staffId: ID.sales, role: 'sales' }) });
  if (u.pathname === '/__staff' && req.method === 'POST') {
    let raw = ''; for await (const c of req) raw += c;
    const next = JSON.parse(raw || '{}').role;
    if (!ID[next]) return json(res, 400, { error: 'unknown role' });
    role = next; await inner.close(); inner = await start();
    return json(res, 200, { role });
  }
  if (u.pathname === '/__customer' && req.method === 'POST') {
    let raw = ''; for await (const c of req) raw += c;
    const b = JSON.parse(raw || '{}');
    who = b.refusal ? { customerRefusal: b.refusal } : { customer: { id: b.sub ?? randomUUID(), email: b.email } };
    await inner.close(); inner = await start();
    return json(res, 200, who);
  }
  const t = new URL(inner.url);
  const p = request({ host: t.hostname, port: t.port, path: req.url, method: req.method, headers: req.headers }, (r) => { res.writeHead(r.statusCode ?? 502, r.headers); r.pipe(res); });
  p.on('error', () => json(res, 502, { error: 'fake hub' }));
  req.pipe(p);
}).listen(PORT, '127.0.0.1', () => console.log(`fake hub on http://127.0.0.1:${PORT}`));
