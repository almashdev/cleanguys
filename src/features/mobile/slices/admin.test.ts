import { beforeEach, describe, expect, it, vi } from 'vitest';

// Admin in the app: only an Admin gets in, only listed reads and actions run, each action passes only the fields its
// site form sends, and every refusal answers in plain words without touching the data.
const db = vi.hoisted(() => ({ server: vi.fn(), door: vi.fn() }));
const leg = vi.hoisted(() => ({ adminJobSave: vi.fn(), adminJobMessage: vi.fn(), adminFleetFee: vi.fn(), adminServiceSave: vi.fn(), adminJob: vi.fn(), adminInvoiceStatus: vi.fn() }));
const kit = vi.hoisted(() => ({ adminSaveDocument: vi.fn(), adminVersionGet: vi.fn() }));
const who = vi.hoisted(() => ({ me: null as null | Record<string, unknown>, opts: [] as unknown[] }));
vi.mock('@/lib/db', () => ({ server: db.server, door: db.door }));
vi.mock('@/lib/env', () => ({ env: { sessionSecret: () => 'a'.repeat(40) } }));
vi.mock('@/features/admin/legacy', () => ({ ...leg, adminDashboard: vi.fn(), adminJobs: vi.fn(), adminCustomers: vi.fn(), adminFinancials: vi.fn(), adminFleets: vi.fn(), adminInvoices: vi.fn(), adminServices: vi.fn() }));
vi.mock('@/features/learn/server', () => ({ learn: { admin: vi.fn(), save: vi.fn() } }));
vi.mock('@/server/investor', () => ({ investorDeps: () => ({ brand: { origin: 'https://cleanguys.example.test' } }) }));
vi.mock('@/content/deck', () => ({ deck: { business: 'CleanGuys', title: 'Deck', slides: [] } }));
vi.mock('@almash/kit/investor', () => ({ adminRead: vi.fn(), adminArchive: vi.fn(), adminSendLink: vi.fn(), adminSaveInvestor: vi.fn(), adminSaveDocument: kit.adminSaveDocument, adminVersionGet: kit.adminVersionGet, longDate: () => '', shownKinds: () => [], versionLine: () => '' }));
vi.mock('./staff', () => ({
  staffDoor: async (_ctx: unknown, run: (me: unknown) => Promise<Response>, o: { admin?: boolean } = {}) => {
    who.opts.push(o);
    if (!who.me) return Response.json({ ok: false, code: 'auth' }, { status: 401 });
    if (o.admin && who.me.role !== 'admin') return Response.json({ ok: false, code: 'refused' }, { status: 403 });
    return run(who.me);
  }
}));

import { ACTS, READS, mobileModule as mod, settingValue } from './admin';
import { matchRoute } from '../contract';

const ADMIN = { id: '0b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c11', aal: 'aal2', role: 'admin', grace: false, suspended: false };
const JOB = '1c2d3e4f-0000-4000-8000-000000000001';
const call = async (path: string, body: unknown) => {
  const m = matchRoute('POST', path, mod.routes)!;
  const res = await mod.handle({ req: new Request(`https://cleanguys.test/api/m/v1${path}`, { method: 'POST' }), route: m.route, params: m.params, body, email: null, session: null });
  return { status: res.status, json: (await res.json()) as { ok: boolean; data?: Record<string, unknown>; error?: string } };
};
beforeEach(() => { vi.clearAllMocks(); who.me = ADMIN; who.opts = []; });

describe('who gets in', () => {
  it('every route is checked by the module and asks for an Admin', async () => {
    expect(mod.routes.every((r) => r.auth === 'module' && r.method === 'POST')).toBe(true);
    for (const r of mod.routes) await call(r.path, {});
    expect(who.opts).toEqual(mod.routes.map(() => ({ admin: true })));
  });
  it('answers 401 without a sign-in and 403 for another role, before any data is read', async () => {
    who.me = null; expect((await call('/admin/read', { name: 'logs' })).status).toBe(401);
    who.me = { ...ADMIN, role: 'finance' }; expect((await call('/admin/act', { name: 'approvePayout', params: { id: JOB } })).status).toBe(403);
    expect(db.door).not.toHaveBeenCalled();
  });
  it('runs only listed reads and actions', async () => {
    expect((await call('/admin/read', { name: 'constructor' })).status).toBe(404);
    expect((await call('/admin/act', { name: 'dropEverything' })).status).toBe(404);
    expect(Object.keys(READS)).toContain('investors'); expect(Object.keys(ACTS)).toContain('academySave');
  });
});

describe('the older pages', () => {
  it('a job that is not there answers 404', async () => {
    leg.adminJob.mockResolvedValueOnce(null);
    expect((await call('/admin/read', { name: 'job', params: { id: JOB } })).status).toBe(404);
    expect((await call('/admin/read', { name: 'job', params: { id: 'nope' } })).status).toBe(404);
    expect(leg.adminJob).toHaveBeenCalledTimes(1);
  });
  it('saves only status, crew and notes, and refuses an unknown status or crew', async () => {
    leg.adminJobSave.mockResolvedValue(null);
    expect((await call('/admin/act', { name: 'jobSave', params: { job_id: JOB, status: 'completed', fleet_id: '', internal_notes: 'Gate code', final_amount_cad: 1 } })).json.ok).toBe(true);
    expect(leg.adminJobSave).toHaveBeenCalledWith(expect.anything(), JOB, { status: 'completed', fleet_id: '', internal_notes: 'Gate code' });
    expect((await call('/admin/act', { name: 'jobSave', params: { job_id: JOB, status: 'gone' } })).status).toBe(422);
    expect((await call('/admin/act', { name: 'jobSave', params: { job_id: JOB, status: 'paid', fleet_id: 'x' } })).status).toBe(422);
    expect(leg.adminJobSave).toHaveBeenCalledTimes(1);
  });
  it('says why a save was refused, and an empty message never reaches the database', async () => {
    leg.adminJobMessage.mockResolvedValueOnce('That job was not found.');
    const r = await call('/admin/act', { name: 'jobMessage', params: { job_id: JOB, message: 'On our way' } });
    expect(r.json.error).toBe('That job was not found.');
    expect((await call('/admin/act', { name: 'jobMessage', params: { job_id: JOB, message: '  ' } })).status).toBe(422);
  });
  it('a crew fee is a whole percent and a suspension needs a reason', async () => {
    leg.adminFleetFee.mockResolvedValue(null); db.door.mockResolvedValue({ ok: true });
    expect((await call('/admin/act', { name: 'fleetSave', params: { id: JOB, platform_fee_pct: '150' } })).status).toBe(422);
    expect((await call('/admin/act', { name: 'fleetSave', params: { id: JOB, status: 'deleted' } })).status).toBe(422);
    await call('/admin/act', { name: 'fleetSave', params: { id: JOB, platform_fee_pct: '9', owner_email: 'x@example.test' } });
    expect(leg.adminFleetFee).toHaveBeenCalledWith(expect.anything(), JOB, '9');
    expect((await call('/admin/act', { name: 'fleetSave', params: { id: JOB, status: 'suspended' } })).status).toBe(422);
    expect(db.door).not.toHaveBeenCalled();
    await call('/admin/act', { name: 'fleetSave', params: { id: JOB, status: 'suspended', reason: 'Insurance ended' } });
    expect(db.door).toHaveBeenLastCalledWith(expect.anything(), 'staff_do', 'sub_status', { id: JOB, status: 'suspended', reason: 'Insurance ended' });
  });
  it('an application is approved or declined through the staff door, a decline needs a reason, a bad id never reaches the database', async () => {
    db.door.mockResolvedValue({ ok: true });
    expect((await call('/admin/act', { name: 'applicationDecide', params: { id: 'nope', decision: 'approve' } })).status).toBe(422);
    expect((await call('/admin/act', { name: 'applicationDecide', params: { id: JOB, decision: 'maybe' } })).status).toBe(422);
    const noReason = await call('/admin/act', { name: 'applicationDecide', params: { id: JOB, decision: 'decline', reason: ' ' } });
    expect(noReason.status).toBe(422); expect(noReason.json.error).toBe('Write the reason. It goes to the applicant.');
    expect(db.door).not.toHaveBeenCalled();
    expect((await call('/admin/act', { name: 'applicationDecide', params: { id: JOB, decision: 'approve' } })).json.ok).toBe(true);
    expect(db.door).toHaveBeenLastCalledWith(expect.anything(), 'staff_do', 'sub_decide', { id: JOB, approve: true, reason: '' });
    await call('/admin/act', { name: 'applicationDecide', params: { id: JOB, decision: 'decline', reason: 'No insurance' } });
    expect(db.door).toHaveBeenLastCalledWith(expect.anything(), 'staff_do', 'sub_decide', { id: JOB, approve: false, reason: 'No insurance' });
  });
  it('an invoice is never marked paid by hand: a payment goes in the ledger', async () => {
    leg.adminInvoiceStatus.mockResolvedValueOnce('Record the payment on the job in the staff portal.');
    const r = await call('/admin/act', { name: 'invoiceStatus', params: { id: JOB, status: 'paid' } });
    expect(r.status).toBe(422); expect(r.json.error).toMatch(/Record the payment/);
  });
  it('a service price is in dollars and saves by the service\'s own name', async () => {
    leg.adminServiceSave.mockResolvedValue(null);
    expect((await call('/admin/act', { name: 'serviceSave', params: { id: 'window-cleaning', base_price_cad: 'a lot' } })).status).toBe(422);
    expect((await call('/admin/act', { name: 'serviceSave', params: { id: 'x y', base_price_cad: '150' } })).status).toBe(422);
    expect(leg.adminServiceSave).not.toHaveBeenCalled();
    await call('/admin/act', { name: 'serviceSave', params: { id: 'window-cleaning', base_price_cad: '150', unit: 'per visit', active: true } });
    expect(leg.adminServiceSave).toHaveBeenCalledWith(expect.anything(), 'window-cleaning', { price: 150, unit: 'per visit', active: true });
  });
});

describe('door actions and money', () => {
  it('reads settings as the site form does', () => {
    expect(settingValue('true', false)).toBe(true); expect(settingValue('12.5', false)).toBe(12.5);
    expect(settingValue('', true)).toBeNull(); expect(settingValue('', false)).toBe(''); expect(settingValue('Hello', false)).toBe('Hello');
  });
  it('money actions wait while the hub is silent', async () => {
    who.me = { ...ADMIN, grace: true };
    for (const name of Object.keys(ACTS)) expect((await call('/admin/act', { name, params: { id: JOB, on: 'true', key: 'k', value: 'v' } })).status).toBe(503);
    expect(db.door).not.toHaveBeenCalled();
  });
  it('approves a payout through the door with the site\'s words, after the Admin confirms its amount once', async () => {
    const used = new Set<string>();
    db.server.mockImplementation(async (_n: string, p: { jti: string }) => ({ fresh: used.has(p.jti) ? false : (used.add(p.jti), true) }));
    db.door.mockResolvedValue({ waiting: [{ id: JOB, amount_cents: 48000, company: 'Maple Crew' }] });
    const first = await call('/admin/act', { name: 'approvePayout', params: { id: JOB } });
    const c = first.json.data?.confirm as { amount: string; confirm_id: string; message: string };
    expect(c).toMatchObject({ amount: '480.00', message: 'Approve the payout of $480.00 to Maple Crew? It is sent through Airwallex after the hold.' });
    expect(db.door).not.toHaveBeenCalledWith(ADMIN, 'admin_do', 'payout_approve', expect.anything());
    const params = { id: JOB, confirm: true, confirm_id: c.confirm_id, confirm_amount: '480.00' };
    const r = await call('/admin/act', { name: 'approvePayout', params });
    expect(db.door).toHaveBeenCalledWith(ADMIN, 'admin_do', 'payout_approve', { id: JOB });
    expect(r.json.data?.message).toBe('Approved. It is sent through Airwallex after the hold.');
    expect((await call('/admin/act', { name: 'approvePayout', params })).status).toBe(409);
    expect(db.door.mock.calls.filter((x) => x[2] === 'payout_approve')).toHaveLength(1);
  });
  it('switching payouts confirms the new state; a payout no longer waiting is refused', async () => {
    expect((await call('/admin/act', { name: 'switchPayouts', params: { on: 'false' } })).json.data?.confirm).toMatchObject({ amount: 'off' });
    db.door.mockResolvedValueOnce({ waiting: [] });
    expect((await call('/admin/act', { name: 'approvePayout', params: { id: JOB } })).status).toBe(404);
    expect(db.door).not.toHaveBeenCalledWith(ADMIN, 'admin_do', expect.anything(), expect.anything());
  });
  it('a tried payout is cancelled only with the tick, and the page sends the words for it', async () => {
    const f = { id: JOB, reference: 'CG-1', company: 'Maple Crew', amount_cents: 48000, error: 'five tries', status: 'failed', request_id: 'payout_1', transfer_id: null };
    db.server.mockResolvedValue({ fresh: true });
    db.door.mockResolvedValue({ banks: [], waiting: [], failed: [f], on: true });
    const page = (await call('/admin/read', { name: 'payouts' })).json.data as { failed: Array<Record<string, unknown>> };
    expect(page.failed[0]).toMatchObject({ release: true, releaseTick: null, cancelTick: 'I looked in Airwallex and there is no transfer' });
    const params: Record<string, unknown> = { id: JOB, reason: 'Paid another way', checked: false };
    expect((await call('/admin/act', { name: 'cancelPayout', params })).status).toBe(422);
    params.checked = true;
    const c = (await call('/admin/act', { name: 'cancelPayout', params })).json.data?.confirm as { amount: string; confirm_id: string };
    expect(db.door).not.toHaveBeenCalledWith(ADMIN, 'admin_do', expect.anything(), expect.anything());
    await call('/admin/act', { name: 'cancelPayout', params: { ...params, confirm: true, confirm_id: c.confirm_id, confirm_amount: c.amount } });
    expect(db.door).toHaveBeenCalledWith(ADMIN, 'admin_do', 'payout_cancel', { id: JOB, reason: 'Paid another way', checked: true });
  });
  it('a minimum price that is not dollars is refused before the door', async () => {
    expect((await call('/admin/act', { name: 'saveFloor', params: { slug: 'gutters', floor: 'cheap' } })).status).toBe(422);
    expect(db.door).not.toHaveBeenCalled();
  });
  it('a PDF over 20 MB is refused before the kit', async () => {
    expect((await call('/admin/act', { name: 'investorDocument', params: { title: 'Plan', pdf: 'A'.repeat(28_000_001) } })).status).toBe(422);
    expect(kit.adminSaveDocument).not.toHaveBeenCalled();
  });
  it('opens a document version as a full address', async () => {
    kit.adminVersionGet.mockResolvedValueOnce(new Response(null, { status: 303, headers: { location: '/investor/file?x=1' } }));
    expect((await call('/admin/investors/version', { id: JOB })).json.data).toEqual({ kind: 'pdf', url: 'https://cleanguys.example.test/investor/file?x=1' });
    expect((await call('/admin/investors/version', { id: 'bad' })).status).toBe(404);
  });
});

describe('agreements and writing to new companies', () => {
  it('sends the text of an agreement untouched, and the tick and the read mark with a publish', async () => {
    db.door.mockResolvedValue({ ok: true });
    await call('/admin/act', { name: 'saveAgreement', params: { kind: 'subcontractor', title: 'Terms', body: '  # Terms\n\nLine. \n', seen: 's1' } });
    expect(db.door).toHaveBeenCalledWith(ADMIN, 'admin_do', 'agreement_draft_save', { kind: 'subcontractor', title: 'Terms', body: '  # Terms\n\nLine. \n', seen: 's1' });
    await call('/admin/act', { name: 'publishAgreement', params: { kind: 'subcontractor', seen: 's1', read: true } });
    expect(db.door).toHaveBeenCalledWith(ADMIN, 'admin_do', 'agreement_publish', { kind: 'subcontractor', seen: 's1', read: true });
  });
  it('shows the draft filled in with the examples', async () => {
    db.door.mockResolvedValue({ list: [], again: null, one: { kind: 'k', name: 'K', about: 'About.', fields: [{ key: 'company', label: 'Company', example: 'North Crew' }], draft: { title: 'T', body: '# T\n\nWith {{company}}.', by: null, at: '', seen: 's' }, versions: [] } });
    const d = (await call('/admin/read', { name: 'agreements', params: { kind: 'bad kind' } })).json.data as { one: { preview: Array<{ text: string }> } };
    expect(db.door).toHaveBeenCalledWith(ADMIN, 'admin_read', 'agreements', { kind: '' });
    expect(d.one.preview.map((b) => b.text)).toEqual(['T', 'With North Crew.']);
  });
  it('approves one message with the text the Admin read, and nothing else', async () => {
    db.door.mockResolvedValue({ ok: true });
    await call('/admin/act', { name: 'outreachApprove', params: { id: JOB, seen: 'abc', all: true } });
    expect(db.door).toHaveBeenCalledWith(ADMIN, 'admin_do', 'outreach_approve', { id: JOB, seen: 'abc' });
  });
});
