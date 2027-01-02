import { beforeEach, describe, expect, it, vi } from 'vitest';

// Staff in the app: the token, the hub check, the door and the allow-lists. Every refusal path is here.
const db = vi.hoisted(() => ({ server: vi.fn(), door: vi.fn() }));
const hub = vi.hoisted(() => ({ post: vi.fn(), ask: vi.fn() }));
const lim = vi.hoisted(() => ({ hit: vi.fn(async () => true), store: vi.fn(), drop: vi.fn(async () => undefined) }));
const used = vi.hoisted(() => new Set<string>());
vi.mock('@/server/request', () => ({ rateHit: lim.hit, rateKeyOf: async (w: string) => `k:${w}` }));
vi.mock('@/lib/db', () => ({ server: db.server, door: db.door }));
vi.mock('@/lib/env', () => ({ env: { slug: 'cleanguys', hubIssuer: 'https://hub.example.test', sessionSecret: () => 'x'.repeat(40), hubInternalUrl: () => 'https://hub.example.test', toHub: {} } }));
vi.mock('@/server/session', () => ({ hubData: hub.post, hubAsk: hub.ask, ROLES: ['admin', 'sales', 'dispatch', 'finance'], ROLE_MAP: { admin: 'admin', sales: 'sales' } }));
vi.mock('@/server/sub', () => ({ newToken: () => 'T'.repeat(43), tokenHash: (t: string) => `h:${t}`, storeFile: lim.store }));
vi.mock('@/integrations/payments', () => ({ payments: () => ({ adapter: { refund: vi.fn() } }) }));
vi.mock('@/integrations/esign', () => ({ documents: () => ({ get: vi.fn(), delete: lim.drop }) }));
vi.mock('@/features/staff/ledger', () => ({ VIEWS: { tb: 'Trial balance', gl: 'General ledger' }, ledgerTables: () => [], ledgerCsv: () => '' }));

import { ACTS, mobileModule as mod, openFlow, readParams, sealFlow, staffDoor, staffSession, READS } from './staff';
import { mayOpenFile } from '@/server/staff-files';
import type { Role } from '@/server/session';
import { MOBILE_ROUTES, matchRoute } from '../contract';

const TOKEN = 'A'.repeat(43);
const req = (auth: string | null = `Bearer ${TOKEN}`) => new Request('https://cleanguys.test/api/m/v1/staff/me', { headers: auth ? { authorization: auth } : {} });
const now = () => Math.floor(Date.now() / 1000);
const row = (o: Record<string, unknown> = {}) => ({ staff_id: '0b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c11', sid: 'sid-1', aal: 'aal2', role: 'sales', name: 'Ada Appleby', sfa: now(), mv: 1, checked_at: now(), expires_at: now() + 3600, suspended: false, ...o });
const call = async (path: string, body: unknown, auth: string | null = `Bearer ${TOKEN}`) => {
  const m = matchRoute('POST', path, mod.routes)!;
  const res = await mod.handle({ req: new Request(`https://cleanguys.test/api/m/v1${path}`, { method: 'POST', headers: auth ? { authorization: auth } : {} }), route: m.route, params: m.params, body, email: null, session: null });
  return { status: res.status, json: (await res.json()) as { ok: boolean; data?: Record<string, unknown>; error?: string; code?: string } };
};
/** The database double for a signed-in person: the session row, and a one-use memory for confirm ids. */
const signedIn = (o: Record<string, unknown> = {}) => db.server.mockImplementation(async (name: string, p: { jti?: string }) => {
  if (name === 'sso_jti_remember') return { fresh: used.has(p.jti!) ? false : (used.add(p.jti!), true) };
  return row(o);
});
beforeEach(() => { db.server.mockReset(); db.door.mockReset(); hub.post.mockReset(); hub.ask.mockReset(); lim.hit.mockReset(); lim.hit.mockResolvedValue(true); lim.store.mockReset(); lim.drop.mockClear(); used.clear(); });

describe('staffSession', () => {
  it('has no one without a well formed bearer token, and never asks the database then', async () => {
    expect(await staffSession(req(null))).toBeNull();
    expect(await staffSession(req('Bearer short'))).toBeNull();
    expect(await staffSession(req(`Basic ${TOKEN}`))).toBeNull();
    expect(db.server).not.toHaveBeenCalled();
  });
  it('looks the token up by its hash only', async () => {
    db.server.mockResolvedValueOnce(row());
    const me = await staffSession(req());
    expect(db.server).toHaveBeenCalledWith('staff_app_session_state', { token_sha256: `h:${TOKEN}` });
    expect(me).toMatchObject({ role: 'sales', aal: 'aal2', grace: false, suspended: false });
  });
  it('refuses an unknown token, an unknown role and a session without the second step', async () => {
    db.server.mockResolvedValueOnce(null); expect(await staffSession(req())).toBeNull();
    db.server.mockResolvedValueOnce(row({ role: 'owner' })); expect(await staffSession(req())).toBeNull();
    db.server.mockResolvedValueOnce(row({ aal: 'aal1' })); expect(await staffSession(req())).toBeNull();
    db.server.mockResolvedValueOnce(row({ expires_at: now() - 1 })); expect(await staffSession(req())).toBeNull();
  });
  it('asks the hub after 5 minutes and ends the session the hub no longer knows', async () => {
    db.server.mockResolvedValueOnce(row({ checked_at: now() - 400 })).mockResolvedValue({});
    hub.post.mockResolvedValueOnce({ active: false });
    expect(await staffSession(req())).toBeNull();
    expect(db.server).toHaveBeenCalledWith('staff_revoke', { sid: 'sid-1' });
  });
  it('records a good hub check', async () => {
    db.server.mockResolvedValueOnce(row({ checked_at: now() - 400 })).mockResolvedValue({});
    hub.post.mockResolvedValueOnce({ active: true, sfa: 123, mv: 1 });
    expect((await staffSession(req()))?.grace).toBe(false);
    expect(db.server).toHaveBeenCalledWith('staff_app_session_checked', { token_sha256: `h:${TOKEN}`, sfa: 123, mv: 1 });
  });
  it('keeps working without money for 30 minutes while the hub is silent, then ends', async () => {
    hub.post.mockRejectedValue(new Error('hub answered 502'));
    db.server.mockResolvedValueOnce(row({ checked_at: now() - 600 }));
    expect((await staffSession(req()))?.grace).toBe(true);
    db.server.mockResolvedValueOnce(row({ checked_at: now() - 2000 }));
    expect(await staffSession(req())).toBeNull();
  });
});

describe('staffDoor', () => {
  const ok = vi.fn(async () => new Response('{}'));
  const ctx = () => ({ req: req(), route: mod.routes.find((r) => r.path === '/staff/read')! });
  it('limits each signed-in person per route, after the sign-in', async () => {
    db.server.mockResolvedValueOnce(row()); lim.hit.mockResolvedValueOnce(false);
    expect((await staffDoor(ctx(), ok)).status).toBe(429);
    expect(lim.hit).toHaveBeenCalledWith('m:staff:/staff/read', `k:${row().staff_id}`, 120, '1 minute');
  });
  it('answers 401 when not signed in', async () => { db.server.mockResolvedValueOnce(null); expect((await staffDoor(ctx(), ok)).status).toBe(401); expect(ok).not.toHaveBeenCalled(); });
  it('refuses a suspended person except where allowed', async () => {
    db.server.mockResolvedValueOnce(row({ suspended: true })); expect((await staffDoor(ctx(), ok)).status).toBe(403);
    db.server.mockResolvedValueOnce(row({ suspended: true })); expect((await staffDoor(ctx(), ok, { suspended: true })).status).toBe(200);
  });
  it('refuses a non-Admin on an Admin route', async () => { db.server.mockResolvedValueOnce(row()); expect((await staffDoor(ctx(), ok, { admin: true })).status).toBe(403); });
});

describe('the sign-in flow', () => {
  it('opens only an untouched, unexpired flow', () => {
    const f = sealFlow('ticket-1234567890abcdef', 'nonce-1');
    expect(openFlow(f)).toEqual({ ticket: 'ticket-1234567890abcdef', nonce: 'nonce-1' });
    expect(openFlow(`${f}x`)).toBeNull();
    expect(openFlow(`${Buffer.from(JSON.stringify({ t: 'other', n: 'nonce-1', e: now() + 600 })).toString('base64url')}.${f.split('.')[1]}`)).toBeNull();
    expect(openFlow(sealFlow('t', 'n', now() - 601))).toBeNull();
    expect(openFlow(123)).toBeNull();
  });
  it('sends the hub the real contract: biz, email, password and a 16 to 48 character nonce', async () => {
    hub.ask.mockResolvedValueOnce({ ok: true, data: { ticket: 'ticket-1234567890abcdef', second_step: 'Enter the code from your authenticator app, or a recovery code.' } });
    const r = await call('/staff/auth/begin', { email: 'Ada@Example.test', password: 'pw' }, null);
    const [path, sent] = hub.ask.mock.calls[0] as [string, Record<string, string>];
    expect(path).toBe('/internal/v1/sso/app/start');
    expect(Object.keys(sent).sort()).toEqual(['biz', 'email', 'nonce', 'password']);
    expect(sent.biz).toBe('cleanguys'); expect(sent.nonce).toMatch(/^[A-Za-z0-9_-]{16,48}$/);
    expect(openFlow(r.json.data!.flow)).toEqual({ ticket: 'ticket-1234567890abcdef', nonce: sent.nonce });
    expect(r.json.data!.second_step).toBe('Enter the code from your authenticator app, or a recovery code.');
  });
  it('turns each refusal of the hub start into plain words, and tells wrong details from a hub that is not ready', async () => {
    const begin = async (status: number, code: string) => { hub.ask.mockResolvedValueOnce({ ok: false, status, code }); return call('/staff/auth/begin', { email: 'a@example.test', password: 'pw' }, null); };
    let r = await begin(401, 'bad_credentials'); expect([r.status, r.json.code]).toEqual([401, 'auth']);
    r = await begin(409, 'enrol_on_web'); expect([r.status, r.json.ok]).toEqual([200, true]); expect(r.json.data).toEqual({ enrol: expect.stringMatching(/authenticator app on the Almash sign-in page/) });
    r = await begin(429, 'rate_limited'); expect([r.status, r.json.code]).toEqual([429, 'rate']);
    r = await begin(401, 'bad_signature'); expect([r.status, r.json.code]).toEqual([503, 'refused']);
    r = await begin(404, ''); expect([r.status, r.json.code]).toEqual([503, 'refused']);
    hub.ask.mockRejectedValueOnce(new Error('offline'));
    r = await call('/staff/auth/begin', { email: 'a@example.test', password: 'pw' }, null); expect(r.status).toBe(503);
    expect((await call('/staff/auth/begin', { email: '', password: '' }, null)).status).toBe(400);
  });
  it('keeps the sign-in after a wrong or used code, and ends it after too many or a lost ticket', async () => {
    const finish = async (status: number, code: string) => { hub.ask.mockResolvedValueOnce({ ok: false, status, code }); return call('/staff/auth/finish', { flow: sealFlow('ticket-1234567890abcdef', 'n'.repeat(22)), code: '123456' }, null); };
    let r = await finish(401, 'bad_code'); expect([r.status, r.json.code]).toEqual([401, 'refused']);
    r = await finish(401, 'code_reused'); expect(r.json.code).toBe('refused');
    r = await finish(401, 'sign_in_ended'); expect([r.json.code, r.json.error]).toEqual(['auth', 'Too many wrong codes. Start the sign-in again.']);
    r = await finish(401, 'bad_ticket'); expect(r.json.code).toBe('auth');
    r = await finish(403, 'no_access'); expect([r.status, r.json.code]).toEqual([403, 'auth']);
    r = await finish(403, 'invalid_code'); expect(r.json.code).toBe('auth');
    r = await finish(429, 'rate_limited'); expect(r.json.code).toBe('rate');
    expect(hub.ask.mock.calls[0]).toEqual(['/internal/v1/sso/app/verify', { biz: 'cleanguys', ticket: 'ticket-1234567890abcdef', code: '123456' }]);
    expect(db.server).not.toHaveBeenCalledWith('staff_app_session_start', expect.anything());
  });
  it('takes at most 10 codes for one sign-in', async () => {
    lim.hit.mockResolvedValueOnce(false);
    const r = await call('/staff/auth/finish', { flow: sealFlow('ticket-1234567890abcdef', 'n'), code: '123456' }, null);
    expect(r.status).toBe(429);
    expect(lim.hit).toHaveBeenCalledWith('m:staff-finish-ticket', 'k:ticket-1234567890abcdef', 10, '1 hour');
    expect(hub.ask).not.toHaveBeenCalled();
  });
  it('never gives a token without a valid flow, a code and a verified assertion', async () => {
    expect((await call('/staff/auth/finish', { flow: 'nope', code: '123456' }, null)).status).toBe(401);
    expect((await call('/staff/auth/finish', { flow: sealFlow('ticket-1234567890abcdef', 'n'), code: '1' }, null)).status).toBe(400);
    hub.ask.mockResolvedValueOnce({ ok: true, data: { assertion: 'not.a.jws' } });
    const r = await call('/staff/auth/finish', { flow: sealFlow('ticket-1234567890abcdef', 'n'), code: '123456' }, null);
    expect(r.status).toBe(401);
    expect(db.server).not.toHaveBeenCalledWith('staff_app_session_start', expect.anything());
  });
});

describe('reads and actions', () => {
  it('passes only listed parameters that match their rule', () => {
    expect(readParams('jobs', { filter: 'open', q: 'Pat', extra: 'x' })).toEqual({ filter: 'open', q: 'Pat' });
    expect(readParams('jobs', { filter: 'drop table' })).toEqual({});
    expect(readParams('job', { id: '../x' })).toEqual({});
    expect(readParams('reviews', { max_stars: '2' })).toEqual({ max_stars: 2 });
    expect(readParams('settings', {})).toBeNull();
  });
  it('refuses a read or an action that is not on the list', async () => {
    db.server.mockResolvedValue(row());
    expect((await call('/staff/read', { name: 'settings' })).status).toBe(404);
    expect((await call('/staff/read', { name: 'toString' })).status).toBe(404);
    expect((await call('/staff/act', { name: 'setting_set', params: {} })).status).toBe(404);
    expect((await call('/staff/act', { name: 'constructor', params: {} })).status).toBe(404);
    expect(db.door).not.toHaveBeenCalled();
  });
  it('reads through the door as the signed-in person', async () => {
    db.server.mockResolvedValue(row()); db.door.mockResolvedValueOnce([{ id: 'j' }]);
    const r = await call('/staff/read', { name: 'jobs', params: { filter: 'open' } });
    expect(r.json.data).toEqual([{ id: 'j' }]);
    expect(db.door).toHaveBeenCalledWith(expect.objectContaining({ id: row().staff_id, aal: 'aal2' }), 'staff_read', 'jobs', { filter: 'open' });
  });
  it('acts through the door with the site action\'s door name and words', async () => {
    db.server.mockResolvedValue(row()); db.door.mockResolvedValueOnce({});
    const r = await call('/staff/act', { name: 'claimLead', params: { id: 'abc' } });
    expect(r.json.data).toEqual({ message: 'This lead is yours.' });
    expect(db.door).toHaveBeenCalledWith(expect.anything(), 'staff_do', 'lead_claim', { id: 'abc' });
  });
  it('holds money actions and Admin changes while the hub is silent', async () => {
    hub.post.mockRejectedValue(new Error('hub answered 502'));
    db.server.mockResolvedValue(row({ checked_at: now() - 600 }));
    for (const name of ['askRefund', 'decideRefund', 'retryRefund', 'recordPayment', 'overrideTip', 'savePromo', 'overrideEvidence']) expect((await call('/staff/act', { name, params: {} })).status).toBe(503);
    expect(db.door).not.toHaveBeenCalled();
  });
  it('a money action asks first, runs once when confirmed with the amount, and refuses a double tap', async () => {
    signedIn(); db.door.mockResolvedValue({ ready: false });
    const first = await call('/staff/act', { name: 'askRefund', params: { job_id: 'j', amount: '5' } });
    const c = first.json.data!.confirm as { amount: string; confirm_id: string; message: string };
    expect(c).toMatchObject({ amount: '5.00', message: 'Ask for a refund of $5.00 to the client?' });
    expect(db.door).not.toHaveBeenCalled();
    const params = { job_id: 'j', amount: '5', confirm: true, confirm_id: c.confirm_id, confirm_amount: '5.00' };
    expect((await call('/staff/act', { name: 'askRefund', params })).json.data).toEqual({ message: 'Refund asked. It waits for an Admin who did not ask for it.' });
    expect(db.door).toHaveBeenCalledTimes(1);
    const tap = await call('/staff/act', { name: 'askRefund', params });
    expect([tap.status, tap.json.error]).toEqual([409, 'That was already sent. Pull down to see it.']);
    expect(db.door).toHaveBeenCalledTimes(1);
  });
  it('gift cards and partner payouts confirm what the database holds, by the card that was pressed', async () => {
    signedIn({ role: 'finance' }); const id = '0b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c11';
    db.door.mockResolvedValue({ rows: [{ id, number: 'GC-7', amount_cents: 10000, balance_cents: 4000 }], one: { name: 'Riley Realtor', owed_cents: 12345 } });
    expect((await call('/staff/act', { name: 'voidGift', params: { id, number: 'GC-7', reason: 'x' } })).json.data!.confirm).toMatchObject({ amount: '40.00', message: 'Void gift card GC-7? $40.00 is left on it and the code stops working.' });
    expect((await call('/staff/act', { name: 'giftPaidByHand', params: { id, number: 'GC-7', method: 'cash' } })).json.data!.confirm).toMatchObject({ amount: '100.00' });
    expect((await call('/staff/act', { name: 'prepareReferralPayout', params: { id, cents: '12345' } })).json.data!.confirm).toMatchObject({ amount: '123.45', message: 'Prepare a payout of $123.45 to Riley Realtor?' });
    expect((await call('/staff/act', { name: 'voidGift', params: { id: TOKEN, number: 'GC-7' } })).status).toBe(404);
    expect(db.door).not.toHaveBeenCalledWith(expect.anything(), 'staff_do', expect.anything(), expect.anything());
  });
  it('a finder\'s payout is approved by its amount, and only while it waits', async () => {
    signedIn({ role: 'admin' }); const id = '0b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c11';
    db.door.mockResolvedValue({ one: { name: 'Fay Finder', payouts: [{ id: 'y1', cents: 10000, status: 'held' }, { id: 'y2', cents: 5000, status: 'sent' }] } });
    const go = (params: Record<string, unknown>) => call('/staff/act', { name: 'approveFinderPayout', params: { partner: id, ...params } });
    const c = (await go({ id: 'y1' })).json.data!.confirm as { confirm_id: string };
    expect(c).toMatchObject({ amount: '100.00', message: 'Approve the payout of $100.00 to Fay Finder?' });
    expect((await go({ id: 'y2' })).status).toBe(404);
    expect(db.door).not.toHaveBeenCalledWith(expect.anything(), 'admin_do', expect.anything(), expect.anything());
    expect((await go({ id: 'y1', confirm: true, confirm_id: c.confirm_id, confirm_amount: '100.00' })).status).toBe(200);
    expect(db.door).toHaveBeenLastCalledWith(expect.anything(), 'admin_do', 'payout_release', { id: 'y1' });
  });
  it('a crew company step passes only what that step needs, and Give it back is the one of the inbox', async () => {
    signedIn(); db.door.mockResolvedValue({ ok: true });
    await call('/staff/act', { name: 'crewLeadDo', params: { id: 'c1', do: 'take', why: 'x', fleet_id: 'f' } });
    expect(db.door).toHaveBeenLastCalledWith(expect.anything(), 'staff_do', 'crew_lead_do', { id: 'c1', do: 'take' });
    await call('/staff/act', { name: 'crewLeadDo', params: { id: 'c1', do: 'close', why: 'No van' } });
    expect(db.door).toHaveBeenLastCalledWith(expect.anything(), 'staff_do', 'crew_lead_do', { id: 'c1', do: 'close', why: 'No van' });
    await call('/staff/act', { name: 'releaseLead', params: { id: 'l1' } });
    expect(db.door).toHaveBeenLastCalledWith(expect.anything(), 'staff_do', 'inbox_do', { do: 'release', c: 'lead:l1' });
  });
  it('an e-Transfer and a payment put right confirm the amount the database has, and a wrong amount is never read as taking it back', async () => {
    signedIn({ role: 'finance' });
    db.door.mockResolvedValue({ waiting: [{ id: 'b1', amount_cents: 11300 }], open: [{ item: 'invoice:1', number: 'J-5001' }], money: { payments: [{ id: 'p1', amount_cents: 11300, can_fix: true }, { id: 'p2', amount_cents: 11300, can_fix: false }] }, loose: [{ id: 'p3', amount_cents: 5000, can_fix: true }] });
    const ask = async (name: string, params: Record<string, unknown>) => call('/staff/act', { name, params });
    expect((await ask('settleETransfer', { id: 'b1', do: 'record', item: 'invoice:1' })).json.data!.confirm).toMatchObject({ amount: '113.00', message: 'Record $113.00 on J-5001? The client gets a receipt by email.' });
    expect((await ask('settleETransfer', { id: 'b1', do: 'record', item: 'invoice:2' })).status).toBe(400);
    expect((await ask('settleETransfer', { id: 'gone', do: 'record', item: 'invoice:1' })).status).toBe(404);
    expect((await ask('fixPayment', { job_id: 'j', payment_id: 'p1', do: 'take_back', reason: 'typed twice' })).json.data!.confirm).toMatchObject({ amount: '113.00' });
    expect((await ask('fixPayment', { job_id: 'j', payment_id: 'p1', do: 'amount', amount: '100', reason: 'typed wrong' })).json.data!.confirm).toMatchObject({ amount: '100.00', message: 'Change the payment of $113.00 to $100.00? The client gets one email.' });
    expect((await ask('fixPayment', { job_id: 'j', payment_id: 'p1', amount: '100', reason: 'typed wrong' })).status).toBe(400); // nothing chosen is never read as taking it back
    expect((await ask('fixPayment', { job_id: 'j', payment_id: 'p1', do: 'amount', amount: '', reason: 'typed wrong' })).status).toBe(400);
    expect((await ask('fixPayment', { payment_id: 'p3', do: 'gave_back', reason: 'sent it back' })).json.data!.confirm).toMatchObject({ amount: '50.00', message: 'Write down that $50.00 went back to the client? They get an email.' });
    expect((await ask('fixPayment', { job_id: 'j', payment_id: 'p2', do: 'take_back', reason: 'typed twice' })).status).toBe(404);
    expect(db.door).not.toHaveBeenCalledWith(expect.anything(), 'staff_do', expect.anything(), expect.anything());
  });
  it('an invoice to anyone is sent only after its total was shown, and the lines go on as typed', async () => {
    signedIn({ role: 'finance' });
    db.door.mockImplementation(async (_s: unknown, call: string) => (call === 'staff_read' ? { tax_bp: 1300, invoices: [] } : { number: 'CG-I-1', amount_cents: 22600 }));
    const params = { request_key: 'k', email: 'client@example.test', title: 'Gutters', lines: [{ label: 'Gutters', quantity: '2', unit: '100', taxed: 'yes' }, { label: '', quantity: '1', unit: '', taxed: 'yes' }] };
    const c = (await call('/staff/act', { name: 'writeInvoice', params })).json.data!.confirm as { amount: string; confirm_id: string; message: string };
    expect(c.amount).toBe('226.00'); expect(c.message).toContain('$200.00 and $26.00 HST');
    expect(db.door).not.toHaveBeenCalledWith(expect.anything(), 'staff_do', expect.anything(), expect.anything());
    const sent = await call('/staff/act', { name: 'writeInvoice', params: { ...params, confirm: true, confirm_id: c.confirm_id, confirm_amount: c.amount } });
    expect(sent.json.data!.message).toContain('CG-I-1 of $226.00');
    expect(db.door).toHaveBeenLastCalledWith(expect.anything(), 'staff_do', 'invoice_write', expect.objectContaining({ request_key: 'k', lines: [{ label: 'Gutters', quantity: '2', unit: '100', taxed: true }] }));
    expect((await call('/staff/act', { name: 'writeInvoice', params: { ...params, lines: [] } })).status).toBe(400);
  });
  it('a payment on an invoice to anyone is found there, and a split asks with the part that moves', async () => {
    signedIn({ role: 'finance' }); db.door.mockResolvedValue({ invoices: [{ id: 'i1', number: 'CG-I-1', amount_cents: 11300, left_cents: 0, payments: [{ id: 'p1', amount_cents: 11300, can_fix: true }] }] });
    const ask = (params: Record<string, unknown>) => call('/staff/act', { name: 'fixPayment', params: { invoice_id: 'i1', payment_id: 'p1', reason: 'two jobs', ...params } });
    expect((await ask({ do: 'split', amount: '40', to: 'CG-J-2' })).json.data!.confirm).toMatchObject({ amount: '40.00', message: 'Move $40.00 of the $113.00 to CG-J-2? Both clients get an email.' });
    expect((await ask({ do: 'split', amount: '', to: 'CG-J-2' })).status).toBe(400);
    expect((await ask({ do: 'take_back', invoice_id: 'i2' })).status).toBe(404);
  });
  it('a statement that changed since it was read is not approved', async () => {
    signedIn({ role: 'finance' }); const id = '0b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c11';
    db.door.mockResolvedValue({ statements: [{ id, company: 'Bright Crew', month: '2027-01-01', closing_cents: -500, status: 'draft' }] });
    expect((await call('/staff/act', { name: 'approveStatement', params: { id, closing_cents: '100' } })).status).toBe(409);
    expect((await call('/staff/act', { name: 'approveStatement', params: { id, closing_cents: '-500' } })).json.data!.confirm).toMatchObject({ amount: '-5.00', message: 'Approve the January 2027 statement of Bright Crew with minus $5.00 carried forward? The company gets the email.' });
  });
  it('a receipt is stored first and taken away when the expense is refused; a key the phone names is never used', async () => {
    signedIn({ role: 'sales' }); lim.store.mockResolvedValue({ ok: true, key: 'receipts/a.jpg' });
    db.door.mockResolvedValueOnce({ id: 'e1' });
    const params = { request_key: 'k', vendor: 'Shop', amount: '5', memo: 'Soap', paid_from: 'me', receipt: 'aGk=', receipt_key: 'sub-docs/other.pdf' };
    expect((await call('/staff/expense-file', { name: 'sendExpense', params })).json.data!.message).toContain('Sent.');
    expect(db.door).toHaveBeenCalledWith(expect.anything(), 'staff_do', 'expense_send', expect.objectContaining({ receipt_key: 'receipts/a.jpg', receipt_type: 'image/jpeg', paid_from: 'me' }));
    db.door.mockResolvedValueOnce({ id: 'e1' }); await call('/staff/act', { name: 'sendExpense', params });
    expect(db.door.mock.lastCall![3]).not.toHaveProperty('receipt_key');
    expect(lim.drop).not.toHaveBeenCalled();
    db.door.mockRejectedValueOnce(new Error('month closed')); await expect(call('/staff/expense-file', { name: 'sendExpense', params })).rejects.toThrow('month closed');
    expect(lim.drop).toHaveBeenCalledWith('receipts/a.jpg');
    expect((await call('/staff/expense-file', { name: 'askRefund', params })).status).toBe(404);
    expect((await call('/staff/expense-file', { name: 'sendExpense', params: { ...params, receipt: '' } })).status).toBe(400);
  });
  it('refuses a confirm without the amount it showed, and an amount that is not dollars', async () => {
    signedIn();
    const c = (await call('/staff/act', { name: 'recordPayment', params: { job_id: 'j', amount: '40' } })).json.data!.confirm as { confirm_id: string };
    expect((await call('/staff/act', { name: 'recordPayment', params: { job_id: 'j', amount: '40', confirm: true, confirm_id: c.confirm_id } })).status).toBe(409);
    expect((await call('/staff/act', { name: 'recordPayment', params: { job_id: 'j', amount: '400', confirm: true, confirm_id: c.confirm_id, confirm_amount: '400.00' } })).status).toBe(409);
    expect((await call('/staff/act', { name: 'recordPayment', params: { job_id: 'j', amount: 'lots' } })).status).toBe(400);
    expect(db.door).not.toHaveBeenCalled();
    const named = { job_id: 'j', invoice_id: 'inv-1', amount: '40' };
    const n = (await call('/staff/act', { name: 'recordPayment', params: named })).json.data!.confirm as { confirm_id: string };
    await call('/staff/act', { name: 'recordPayment', params: { ...named, confirm: true, confirm_id: n.confirm_id, confirm_amount: '40.00' } });
    expect(db.door).toHaveBeenCalledWith(expect.anything(), 'staff_do', 'payment_manual', expect.objectContaining({ job_id: 'j', invoice_id: 'inv-1' }));
  });
  it('a refund decision and a booking without signature confirm the amount the database has', async () => {
    signedIn({ role: 'admin' });
    db.door.mockResolvedValueOnce([{ id: 'r1', amount_cents: 2500, status: 'waiting' }]);
    expect((await call('/staff/act', { name: 'decideRefund', params: { id: 'r1', answer: 'approve' } })).json.data!.confirm).toMatchObject({ amount: '25.00', message: 'Approve and send the refund of $25.00?' });
    db.door.mockResolvedValueOnce([]);
    expect((await call('/staff/act', { name: 'decideRefund', params: { id: 'r1', answer: 'approve' } })).status).toBe(404);
    db.door.mockResolvedValueOnce([{ id: 'r1', amount_cents: 2500, status: 'approved' }]);
    expect((await call('/staff/act', { name: 'retryRefund', params: { id: 'r1' } })).json.data!.confirm).toMatchObject({ amount: '25.00', message: 'Check the refund of $25.00 again? It is sent only if it was not sent before.' });
    db.door.mockResolvedValueOnce([{ id: 'r1', amount_cents: 2500, status: 'done' }]);
    expect((await call('/staff/act', { name: 'retryRefund', params: { id: 'r1' } })).status).toBe(404);
    db.door.mockResolvedValueOnce({ total_cents: 113000 });
    expect((await call('/staff/act', { name: 'bookQuoteNow', params: { id: '0b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c11', reason: 'phone' } })).json.data!.confirm).toMatchObject({ amount: '1130.00' });
    expect(db.door).not.toHaveBeenCalledWith(expect.anything(), 'staff_do', expect.anything(), expect.anything());
  });
  it('checks the fee before it stores evidence photos, and stores them under the job the database names', async () => {
    signedIn();
    db.door.mockRejectedValueOnce(new Error('Your role does not include this.'));
    await expect(call('/staff/evidence', { params: { charge_id: 'c1', job_id: '0b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c11', photos: ['aGk='] } })).rejects.toThrow('role');
    expect(lim.store).not.toHaveBeenCalled();
    db.door.mockClear();
    const job = '1c2d3e4f-0000-4000-8000-000000000001';
    db.door.mockResolvedValueOnce({ job_id: job }).mockResolvedValueOnce({ ok: true });
    lim.store.mockResolvedValueOnce({ ok: true, key: `evidence/${job}/a.jpg` });
    const r = await call('/staff/evidence', { params: { charge_id: 'c1', job_id: 'ignored', photos: ['aGk='] } });
    expect(r.json.data).toEqual({ message: 'Evidence saved.' });
    expect(db.door).toHaveBeenNthCalledWith(1, expect.anything(), 'staff_do', 'fee_evidence_attach', { charge_id: 'c1', check_only: 'true' });
    expect(lim.store).toHaveBeenCalledWith(expect.anything(), `evidence/${job}`, 'photo');
    expect(db.door).toHaveBeenNthCalledWith(2, expect.anything(), 'staff_do', 'fee_evidence_attach', expect.objectContaining({ charge_id: 'c1', keys: [`evidence/${job}/a.jpg`] }));
    expect((await call('/staff/act', { name: 'attachEvidence', params: {} })).status).toBe(404);
  });
  it('a save that names photos sent ahead takes only this person\u2019s uploads for that fee, checked in the database', async () => {
    const job = '1c2d3e4f-0000-4000-8000-000000000001', upload = '2d3e4f5a-0000-4000-8000-000000000002';
    db.server.mockImplementation(async (name: string) => (name === 'upload_answers' ? [`evidence/${job}/b.jpg`] : row()));
    const r = await call('/staff/evidence', { params: { charge_id: 'c1', job_id: job, uploads: [upload] } });
    expect(r.json.data).toEqual({ message: 'Evidence saved.' });
    expect(db.server).toHaveBeenCalledWith('upload_answers', { owner: 'staff-0b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c11', place: 'evidence', about: 'c1', keys: [upload] });
    expect(db.door).toHaveBeenCalledWith(expect.anything(), 'staff_do', 'fee_evidence_attach', expect.objectContaining({ charge_id: 'c1', keys: [`evidence/${job}/b.jpg`] }));
    expect((await call('/staff/evidence-photo', { kind: 'job_id', id: job })).status).toBe(422);
    expect((await call('/staff/evidence-photo', { kind: 'charge_id', id: job }, null)).status).toBe(401);
  });
  it('a suspended person reaches only who-am-I and the restore request', async () => {
    db.server.mockResolvedValue(row({ suspended: true }));
    expect((await call('/staff/read', { name: 'overview' })).status).toBe(403);
    expect((await call('/staff/act', { name: 'closeTodo', params: { id: 'x' } })).status).toBe(403);
    expect((await call('/staff/restore', {})).status).toBe(200);
  });
  it('serves only private file keys of the known shapes', async () => {
    db.server.mockResolvedValue(row());
    expect((await call('/staff/file', { key: '../../etc/passwd' })).status).toBe(404);
    expect((await call('/staff/file', { key: 'public/x.jpg' })).status).toBe(404);
  });
  it('opens a file for the roles whose pages show it', () => {
    expect(['admin', 'sales', 'dispatch', 'finance'].filter((r) => mayOpenFile(r as Role, 'quote-photos/2026/12/a.jpg'))).toEqual(['admin', 'sales']);
    expect((['dispatch', 'finance', 'sales'] as Role[]).every((r) => mayOpenFile(r, 'job-photos/before/a.jpg') && mayOpenFile(r, 'sub-docs/x/a.pdf'))).toBe(true);
    expect(mayOpenFile('admin', '../x.jpg')).toBe(false);
  });
  it('lists each read and action once, and every route is module-checked, limited and unique', () => {
    expect(Object.keys(READS).length).toBeGreaterThan(20);
    expect(Object.values(ACTS).every((x) => ['staff_do', 'admin_do'].includes(x.call))).toBe(true);
    expect(mod.routes.every((r) => r.auth === 'module' && r.perMinute > 0 && r.perMinute <= 120)).toBe(true);
    for (const r of mod.routes) expect(matchRoute(r.method, r.path)).toBeNull();
    expect(new Set(mod.routes.map((r) => r.path)).size).toBe(mod.routes.length);
    expect(MOBILE_ROUTES.length).toBeGreaterThan(0);
  });
});
it('a decline says whether the client was emailed or has to be called', async () => {
  signedIn();
  const decline = async (emailed: boolean) => { db.door.mockResolvedValueOnce({ ok: true, emailed }); return (await call('/staff/act', { name: 'declineRequest', params: { request_id: row().staff_id, message: 'Too far.' } })).json.data?.message; };
  expect(await decline(true)).toMatch(/gets your reason by email/);
  expect(await decline(false)).toMatch(/No email could be sent.*Call them/);
});

it('pay terms: only an Admin gets the fields, and the form sends what the website sends', async () => {
  const t = { kind: 'split', value: 7250, tiers: [{ from: 10, value: 7500 }], site_fee_bps: null, note: null, words: ['72.5 percent of the price.'], done: 1, now: 7250, set_at: null, set_by: null, commission: null, suggested: null, staff: [], before: [] };
  for (const role of ['admin', 'dispatch']) {
    db.server.mockResolvedValue(row({ role })); db.door.mockResolvedValue({ id: 'x', pay_terms: t });
    const d = (await call('/staff/read', { name: 'sub', params: { id: row().staff_id } })).json.data as { pay_terms: { lines: string[]; fields: Array<{ k: string; init?: string }> | null } };
    expect(d.pay_terms.lines[1]).toBe('Now: 1 finished job counts, so it gets 72.5 percent.');
    if (role === 'admin') expect(d.pay_terms.fields!.find((f) => f.k === 'pay_1')!.init).toBe('75'); else expect(d.pay_terms.fields).toBeNull();
  }
  expect(ACTS.savePayTerms!.params({ id: 'x', kind: 'rate', value: '300', from_1: '5', pay_1: '320', tell: true })).toMatchObject({ kind: 'rate', value: '300', tell: true });
  expect((ACTS.savePayTerms!.params({ from_1: '5', pay_1: '320' }).tiers as unknown[])[0]).toEqual({ from: '5', value: '320' });
});

it('the amounts of the screen go with the press, and an app from before the commission still approves', () => {
  expect(ACTS.markCommissionPaid!.params({ staff_id: 's', cents: '1244' })).toEqual({ staff_id: 's', cents: '1244' });
  expect(ACTS.decidePayout!.params({ id: 'x', decision: 'approve', cents: '24168', commission_cents: '688' })).toEqual({ id: 'x', decision: 'approve', note: '', cents: '24168', commission_cents: '688' });
  expect(ACTS.decidePayout!.params({ id: 'x', decision: 'approve' })).toEqual({ id: 'x', decision: 'approve', note: '' });
  expect((ACTS.addExpense!.done as (p: object, r: unknown) => string)({}, { ok: true, waits: true })).toMatch(/another person books it/);
});
