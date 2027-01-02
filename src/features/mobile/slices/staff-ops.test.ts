import { beforeEach, describe, expect, it, vi } from 'vitest';

// Staff pages in the app: the allow-lists, the refusal paths and the shapes the site's pages rely on.
const m = vi.hoisted(() => ({ door: vi.fn(), server: vi.fn(), chat: vi.fn(), learn: { guides: vi.fn(), home: vi.fn(), section: vi.fn(), attempt: vi.fn(), seen: vi.fn() }, docAdd: vi.fn(), sign: vi.fn(), store: vi.fn(), shot: vi.fn(), bug: vi.fn(), map: vi.fn(), me: { id: '0b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c11', aal: 'aal2', role: 'sales' as string, suspended: false, grace: false } }));
vi.mock('@/lib/db', () => ({ door: m.door, server: m.server }));
vi.mock('@/lib/env', () => ({ env: { siteOrigin: 'https://cleanguys.test' } }));
vi.mock('@/lib/schema-marker', () => ({ SCHEMA_MARKER: '0079' }));
vi.mock('@/integrations/search', () => ({ gscConfig: () => ({ keys: null }) }));
vi.mock('@/integrations/esign', () => ({ documents: () => ({ get: async () => ({ body: new Uint8Array([1, 2, 3]) }) }) }));
vi.mock('@/server/chat', () => ({ chatStaff: m.chat }));
vi.mock('@/server/bug-report', () => ({ storeBugReport: m.store, bugShot: m.shot, bugReportRoute: (who: (r: Request) => Promise<unknown>) => async (r: Request) => m.bug(await who(r), r) }));
vi.mock('@/server/live-map', () => ({ liveMapFor: m.map }));
vi.mock('@/server/sign-docs', () => ({ signDocs: { act: m.sign } }));
vi.mock('@/server/company-document-file', () => ({ addCompanyDocumentVersion: m.docAdd }));
vi.mock('@/server/grid', () => ({ gridCounts: async () => ({ indexed: 5 }) }));
vi.mock('@/features/learn/server', () => ({ learn: m.learn }));
vi.mock('./staff', () => ({
  SUSPENDED: 'Your access is suspended.',
  staffDoor: async (_c: unknown, run: (me: unknown) => Promise<Response>, o: { admin?: boolean; suspended?: boolean } = {}) => {
    if (m.me.suspended && !o.suspended) return Response.json({ ok: false, code: 'refused' }, { status: 403 });
    if (o.admin && m.me.role !== 'admin') return Response.json({ ok: false, error: 'This needs an Admin.' }, { status: 403 });
    return run(m.me);
  }
}));

import { ACTS, copyFor, READS, mobileModule as mod, readParams } from './staff-ops';
import { MOBILE_ROUTES, matchRoute } from '../contract';

const call = async (path: string, body: unknown) => {
  const x = matchRoute('POST', path, mod.routes)!;
  const res = await mod.handle({ req: new Request(`https://cleanguys.test/api/m/v1${path}`, { method: 'POST' }), route: x.route, params: x.params, body, email: null, session: null });
  return { status: res.status, json: (await res.json()) as { ok: boolean; data?: any; error?: string } };
};
beforeEach(() => { Object.values(m.learn).forEach((f) => f.mockReset()); m.door.mockReset(); m.server.mockReset(); m.chat.mockReset(); m.docAdd.mockReset(); m.sign.mockReset(); m.store.mockReset(); m.shot.mockReset(); m.me.role = 'sales'; m.me.grace = false; m.me.suspended = false; m.bug.mockReset(); m.map.mockReset(); });

describe('routes', () => {
  it('are unique, limited and owned by the module that checks the caller', () => {
    const keys = mod.routes.map((r) => `${r.method} ${r.path}`);
    expect(new Set(keys).size).toBe(keys.length);
    expect(mod.routes.every((r) => r.auth === 'module' && r.perMinute > 0 && r.perMinute <= 240)).toBe(true);
    expect(keys.some((k) => MOBILE_ROUTES.some((x) => `${x.method} ${x.path}` === k))).toBe(false);
  });
});

describe('reads', () => {
  it('know their name and only pass their own keys, each by its rule', () => {
    expect(readParams('nope', {})).toBeNull();
    expect(readParams('constructor', {})).toBeNull();
    expect(readParams('messages', { id: 'x', extra: 1 })).toEqual({ id: '' });
    expect(readParams('messages', { id: m.me.id })).toEqual({ id: m.me.id });
    expect(readParams('visitors', { view: 'history' })).toEqual({ view: 'history' });
    expect(readParams('visitors', { view: 'all' })).toEqual({ view: 'live' });
    expect(readParams('search', { q: 'ab\ncd' })).toEqual({});
    expect(Object.keys(READS).length).toBe(19);
    expect(READS.live_map).toMatchObject({ call: 'staff_read', name: 'live_map' });
  });
  it('run the door read the site page runs, with the caller as the person', async () => {
    m.door.mockResolvedValue({ rows: [] });
    const r = await call('/staff/ops/read', { name: 'unanswered', params: {} });
    expect(r.json.ok).toBe(true);
    expect(r.json.data.copy.title).toBe('Unanswered');
    expect(m.door).toHaveBeenCalledWith(m.me, 'staff_read', 'unanswered', {});
  });
  it('send the page\'s words with its data, and how long each row has waited', async () => {
    m.door.mockResolvedValue({ sla_minutes: 15, rows: [{ minutes: 75 }] });
    const r = (await call('/staff/ops/read', { name: 'unanswered', params: {} })).json.data;
    expect(r.copy.sub).toMatch(/Past 15 minutes/);
    expect(r.data.rows[0].wait).toBe('1 h 15 min');
    m.door.mockResolvedValue({ rows: [] });
    expect((await call('/staff/ops/read', { name: 'company_documents', params: {} })).json.data.copy.kinds.length).toBe(8);
  });
  it('send Admin reads through admin_read, so the database refuses anyone else', async () => {
    m.door.mockResolvedValue({ rows: [] });
    await call('/staff/ops/read', { name: 'company_documents', params: {} });
    expect(m.door).toHaveBeenCalledWith(m.me, 'admin_read', 'company_documents', {});
  });
  it('answer an unknown read 404 and a short search with nothing, without the database', async () => {
    expect((await call('/staff/ops/read', { name: 'jobs', params: {} })).status).toBe(404);
    expect((await call('/staff/ops/read', { name: 'search', params: { q: 'a' } })).json.data.data).toEqual([]);
    expect(m.door).not.toHaveBeenCalled();
  });
  it('say where each agent stands, in the site\'s words', async () => {
    m.door.mockResolvedValue({ admin: true, roles: [{ role: 'sales', label: 'Sales', enabled: false, has_key: false, academy: { sections: 5, passed: 0, trained: false } }], items: [{ id: 'i', status: 'handed_back', source: 'inbox' }] });
    const r = (await call('/staff/ops/read', { name: 'agents', params: {} })).json.data.data;
    expect(m.door).toHaveBeenCalledWith(m.me, 'staff_read', 'agents', {});
    expect(r.roles[0]).toMatchObject({ state: 'Off: its key is not made yet', can_switch: false });
    expect(r.items[0]).toMatchObject({ status_word: 'Needs a person', source_word: 'Someone waited for an answer' });
  });
  it('name an agent and its desks, and list what we tell customers for an Admin only', async () => {
    const desk = { role: 'dispatch', label: 'Dispatch', name: 'Gordon', enabled: true, has_key: true, academy: { sections: 2, passed: 2, trained: true } }, line = { id: 'k', topic: 'Windows', ask: 'Do you clean inside?', answer: 'Yes, both sides.', status: 'active', asks: true };
    const d = { roles: [{ ...desk, desks: [desk, { ...desk, role: 'admin', label: 'Admin' }] }], items: [{ id: 'i', role: 'admin', status: 'done', source: 'inbox' }], knowledge: { rows: [line], settings: [{ write: '{quote_days}', about: 'how long a quote lasts' }] } };
    m.door.mockResolvedValue({ admin: true, ...d });
    const r = (await call('/staff/ops/read', { name: 'agents', params: {} })).json.data.data;
    expect(r.roles[0]).toMatchObject({ title: 'Gordon, Dispatch', looks_after: 'Dispatch, Admin' });
    expect([r.items[0].who, r.asks]).toEqual(['Gordon, Admin desk', [['dispatch', 'Gordon'], ['admin', 'Gordon, Admin desk']]]);
    expect(r.known).toEqual({ names: '{quote_days} how long a quote lasts', rows: [{ id: 'k', ask: 'Do you clean inside?', says: 'Yes, both sides. May the website say this too?', acts: [['know_on', 'Yes'], ['know_off', 'No, take it away']] }] });
    m.door.mockResolvedValue({ admin: false, ...d });
    expect((await call('/staff/ops/read', { name: 'agents', params: {} })).json.data.data.known).toBeNull();
  });
  it('add the grid counts to the SEO read', async () => {
    m.door.mockResolvedValue({ link: {} });
    expect((await call('/staff/ops/read', { name: 'seo', params: {} })).json.data.data).toMatchObject({ grid: { indexed: 5 }, keys: false });
  });
});

describe('actions', () => {
  it('map to the site action\'s door call and words', async () => {
    m.door.mockResolvedValue(null);
    expect((await call('/staff/ops/act', { name: 'closeTodo', params: { id: 'abc' } })).json.data).toEqual({ message: 'Done.' });
    expect(m.door).toHaveBeenLastCalledWith(m.me, 'staff_do', 'todo_close', { id: 'abc' });
    await call('/staff/ops/act', { name: 'setNoticePref', params: { code: 'lead', email: true } });
    expect(m.door).toHaveBeenLastCalledWith(m.me, 'staff_do', 'notice_pref_set', { code: 'lead', email: true });
    await call('/staff/ops/act', { name: 'saveGamePrize', params: { key: 'k', label: 'L', weight: '5', active: false } });
    expect(m.door).toHaveBeenLastCalledWith(m.me, 'admin_do', 'game_prize_save', { key: 'k', label: 'L', weight: 5, active: false });
  });
  it('ask an agent as the signed-in person, and switch one only while the hub answers', async () => {
    m.door.mockResolvedValue(null);
    await call('/staff/ops/act', { name: 'agentDesk', params: { action: 'ask', role: 'sales', title: 'Which leads are quiet?' } });
    expect(m.door).toHaveBeenLastCalledWith(m.me, 'staff_do', 'agent_desk', { action: 'ask', p: { role: 'sales', title: 'Which leads are quiet?', detail: '' } });
    await call('/staff/ops/act', { name: 'agentDesk', params: { action: 'switch', role: 'sales', on: false } });
    expect(m.door).toHaveBeenLastCalledWith(m.me, 'staff_do', 'agent_desk', { action: 'switch', p: { role: 'sales', on: false } });
    await call('/staff/ops/act', { name: 'agentDesk', params: { action: 'know_add', topic: 'Windows', ask: 'Do you clean inside?', answer: 'Yes, inside and outside.', website: false } });
    expect(m.door).toHaveBeenLastCalledWith(m.me, 'staff_do', 'agent_desk', { action: 'know_add', p: { topic: 'Windows', ask: 'Do you clean inside?', answer: 'Yes, inside and outside.', website: false } });
    m.me.grace = true; m.door.mockClear();
    expect((await call('/staff/ops/act', { name: 'agentDesk', params: { action: 'switch', role: 'sales', on: true } })).status).toBe(503);
    expect(m.door).not.toHaveBeenCalled();
  });
  it('prices of companies come with the words of the page', () => {
    const q = { id: 'q1', supplier: 'North Crew', currency: 'CAD', unit_price: 450, price_terms: null, moq: null, lead_time: '3 days', verified: true, best: true, ended: null }, item = { id: 'i', title: 'Gutters', work: true, quantity: null, quotes: [q, { ...q, id: 'q2', best: false, verified: false }, { ...q, id: 'q3', best: false, unit_price: null }] };
    const lines = copyFor('sourcing', { items: [item], suppliers: [] }).lines as Record<string, { price: string; state: string | null; line: string }>;
    expect(lines.q1!.price).toMatch(/450/); expect(lines.q1!.state).toBeTruthy(); expect(lines.q1!.line).toBe('3 days');
    expect(lines.q2!.state).toBe('To confirm'); expect(lines.q3).toEqual({ price: 'No price', state: null, line: '3 days' });
  });
  it('remind a signer and withdraw a document, and say when the email did not go out', async () => {
    m.sign.mockResolvedValue({ ok: true });
    expect((await call('/staff/ops/act', { name: 'remindSigner', params: { id: 'd', signer: 's', what: 'withdraw' } })).json.data).toEqual({ message: 'Reminder sent.' });
    expect(m.sign).toHaveBeenLastCalledWith(m.me, 'd', { what: 'remind', signer: 's' });
    m.sign.mockResolvedValue({ ok: true, lost: ['Gail Guest'] });
    expect((await call('/staff/ops/act', { name: 'remindSigner', params: { id: 'd', signer: 's' } })).json.error).toMatch(/email to Gail Guest did not go out/);
    m.sign.mockResolvedValue({ ok: false, status: 422, message: 'Write why.' });
    expect((await call('/staff/ops/act', { name: 'withdrawDocument', params: { id: 'd' } })).json.error).toBe('Write why.');
    expect(m.sign).toHaveBeenLastCalledWith(m.me, 'd', { what: 'withdraw', note: '' });
  });
  it('snooze to tomorrow, about 24 hours on', async () => {
    m.door.mockResolvedValue(null);
    await call('/staff/ops/act', { name: 'snoozeTodo', params: { id: 'abc' } });
    const until = new Date((m.door.mock.calls[0]![3] as { until: string }).until).getTime();
    expect(Math.abs(until - Date.now() - 24 * 3600_000)).toBeLessThan(5000);
  });
  it('refuse a name not on the list and never reach the database', async () => {
    expect((await call('/staff/ops/act', { name: 'deleteEverything', params: {} })).status).toBe(404);
    expect((await call('/staff/ops/act', { name: '__proto__', params: {} })).status).toBe(404);
    expect(m.door).not.toHaveBeenCalled();
    expect(Object.keys(ACTS).length).toBe(12);
  });
  it('say "Now add its file" for a new company document and "Saved" for an edit', async () => {
    m.door.mockResolvedValue(null);
    expect((await call('/staff/ops/act', { name: 'saveCompanyDocument', params: { title: 'Lease' } })).json.data.message).toBe('Added. Now add its file.');
    expect((await call('/staff/ops/act', { name: 'saveCompanyDocument', params: { id: 'x', title: 'Lease' } })).json.data.message).toBe('Saved.');
  });
});

describe('while the hub is silent', () => {
  it('Admin changes wait; staff actions go on', async () => {
    m.me.role = 'admin'; m.me.grace = true;
    for (const name of Object.keys(ACTS).filter((k) => ACTS[k]!.call === 'admin_do')) expect((await call('/staff/ops/act', { name, params: {} })).status).toBe(503);
    expect((await call('/staff/ops/bugs', { op: 'update', id: '0b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c11', status: 'fixed' })).status).toBe(503);
    expect((await call('/staff/ops/docs', { op: 'add', document: '0b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c11', data: 'aGk=' })).status).toBe(503);
    expect(m.door).not.toHaveBeenCalled(); expect(m.server).not.toHaveBeenCalled(); expect(m.docAdd).not.toHaveBeenCalled();
    m.door.mockResolvedValueOnce({});
    expect((await call('/staff/ops/act', { name: 'closeTodo', params: { id: 'x' } })).status).toBe(200);
  });
});

describe('chat', () => {
  it('passes only the inbox actions, as the signed-in person', async () => {
    m.chat.mockResolvedValue({ chats: [] });
    expect((await call('/staff/ops/chat', { action: 'inbox', status: 'open' })).json.data).toMatchObject({ chats: [], copy: { title: 'Live chat' } });
    expect(m.chat).toHaveBeenCalledWith(m.me.id, expect.objectContaining({ action: 'inbox', status: 'open' }));
    expect((await call('/staff/ops/chat', { action: 'purge' })).status).toBe(404);
    expect(m.chat).toHaveBeenCalledTimes(1);
    m.me.role = 'finance';
    expect((await call('/staff/ops/chat', { action: 'inbox' })).status).toBe(403);
    expect(m.chat).toHaveBeenCalledTimes(1);
  });
  it('shows a refusal in its words', async () => {
    m.chat.mockResolvedValue({ ok: false, error: 'Not yours.' });
    const r = await call('/staff/ops/chat', { action: 'take', id: 'x' });
    expect(r.status).toBe(422); expect(r.json.error).toBe('Not yours.');
  });
});

describe('who is answering', () => {
  it('asks the database for one conversation, and nothing else', async () => {
    m.door.mockResolvedValue({ by: 'Ana' });
    expect((await call('/staff/ops/inbox', { action: 'answering', c: 'lead:1', do: 'hold', x: 1 })).json.data).toEqual({ by: 'Ana' });
    expect(m.door).toHaveBeenCalledWith(m.me, 'staff_do', 'answering', { c: 'lead:1', do: 'hold' });
    expect((await call('/staff/ops/inbox', { action: 'answering', c: 'lead:1', do: 'take' })).status).toBe(404);
    expect(m.door).toHaveBeenCalledTimes(1);
  });
});

describe('academy', () => {
  it('uses the signed-in person for every call and checks its input', async () => {
    m.learn.section.mockResolvedValue({ slug: 'a-b' });
    await call('/staff/ops/academy', { op: 'section', slug: 'a-b' });
    expect(m.learn.section).toHaveBeenCalledWith(m.me.id, 'a-b');
    expect((await call('/staff/ops/academy', { op: 'section', slug: '../x' })).status).toBe(404);
    expect((await call('/staff/ops/academy', { op: 'attempt', slug: 'a-b', answers: [] })).status).toBe(400);
    expect((await call('/staff/ops/academy', { op: 'attempt', slug: 'a-b', answers: [0, 'x'] })).status).toBe(400);
    expect((await call('/staff/ops/academy', { op: 'seen', lesson: 'nope' })).status).toBe(404);
    expect(m.learn.attempt).not.toHaveBeenCalled();
    m.learn.attempt.mockResolvedValue({ passed: true });
    expect((await call('/staff/ops/academy', { op: 'attempt', slug: 'a-b', answers: [0, 1, 2] })).json.data).toEqual({ passed: true });
  });
  it('turns a database failure into plain words', async () => {
    m.learn.home.mockRejectedValue(new Error('relation "app.learn_x" does not exist'));
    const r = await call('/staff/ops/academy', { op: 'home' });
    expect(r.status).toBe(422); expect(r.json.error).toMatch(/nothing was saved/);
  });
});

describe('bug reports', () => {
  it('lets only an Admin set a status, and only a known one', async () => {
    expect((await call('/staff/ops/bugs', { op: 'update', id: m.me.id, status: 'fixed' })).status).toBe(403);
    m.me.role = 'admin';
    expect((await call('/staff/ops/bugs', { op: 'update', id: m.me.id, status: 'deleted' })).status).toBe(400);
    expect((await call('/staff/ops/bugs', { op: 'update', id: m.me.id, status: 'fixed', note: 'ok' })).json.data).toEqual({ message: 'Saved.' });
    expect(m.server).toHaveBeenCalledWith('kit_bug_report_update', { p_by: m.me.id, p: { id: m.me.id, status: 'fixed', note: 'ok', fixed_in: '' } });
  });
  it('asks the database for the person\'s own reports', async () => {
    m.server.mockResolvedValue({ reports: [] });
    await call('/staff/ops/bugs', { op: 'list' });
    expect(m.server).toHaveBeenCalledWith('kit_bug_reports_read', { p_by: m.me.id, p: {} });
  });
  it('refuses a report that says too little, and stores a good one through the site\'s code', async () => {
    const short = await call('/staff/ops/bugs', { op: 'new', happened: 'bad', severity: 'annoying' });
    expect(short.status).toBe(400); expect(m.store).not.toHaveBeenCalled();
    m.store.mockResolvedValue({ id: 'i', number: 'BUG-1' });
    const ok = await call('/staff/ops/bugs', { op: 'new', happened: 'The page did not open after I tapped Save.', severity: 'annoying' });
    expect(ok.json.data.number).toBe('BUG-1');
  });
  it('returns a picture only when the database lets this person read it', async () => {
    m.shot.mockResolvedValueOnce(null);
    expect((await call('/staff/ops/bugs', { op: 'shot', id: m.me.id, n: 0 })).status).toBe(404);
    expect((await call('/staff/ops/bugs', { op: 'shot', id: m.me.id, n: 9 })).status).toBe(404);
    m.shot.mockResolvedValueOnce({ mime: 'image/png', body: new Uint8Array([1]) });
    expect((await call('/staff/ops/bugs', { op: 'shot', id: m.me.id, n: 1 })).json.data).toEqual({ type: 'image/png', data: 'AQ==' });
  });
});

describe('a bug report whose pictures went ahead', () => {
  it('goes to the website\'s own route as this person, with the picture, its key and every field', async () => {
    m.bug.mockImplementation(async (_who: unknown, r: Request) => { const f = await r.formData(); return Response.json({ ok: true, data: { key: r.headers.get('idempotency-key'), group: f.get('group'), size: (f.get('shot') as File).size, auth: r.headers.get('authorization') } }); });
    const x = matchRoute('POST', '/staff/ops/bug-report', mod.routes)!;
    expect(x.route.form).toBe(true);
    const req = new Request('https://cleanguys.test/api/m/v1/staff/ops/bug-report', { method: 'POST', headers: { 'idempotency-key': 'k1', authorization: 'Bearer x' } });
    const r = await mod.handle({ req, route: x.route, params: {}, body: { group: 'g', shot: new File([new Uint8Array(3)], 'a.jpg') }, email: null, session: null });
    expect(await r.json()).toEqual({ ok: true, data: { key: 'k1', group: 'g', size: 3, auth: null } });
    expect(m.bug.mock.calls[0]![0]).toBe(m.me);
  });
});

describe('the Live map asks for itself', () => {
  const ask = async (q = '') => {
    const x = matchRoute('GET', '/staff/ops/live-map', mod.routes)!;
    const r = await mod.handle({ req: new Request(`https://cleanguys.test/api/m/v1/staff/ops/live-map${q}`), route: x.route, params: {}, body: {}, email: null, session: null });
    return { status: r.status, json: (await r.json()) as { ok: boolean; code?: string; data?: unknown } };
  };
  it('as the signed-in person, with the question handed on', async () => {
    m.map.mockResolvedValue(Response.json({ live_now: 2 }));
    expect(await ask('?now=1')).toEqual({ status: 200, json: { ok: true, data: { live_now: 2 } } });
    expect((m.map.mock.calls[0]![0] as Request).url).toContain('?now=1');
    expect(m.map.mock.calls[0]![1]).toEqual({ id: m.me.id, aal: 'aal2', role: 'sales' });
  });
  it('says not found when it is refused, so the pins go; a busy server is not a refusal', async () => {
    m.map.mockResolvedValueOnce(Response.json({ error: 'You do not have access.' }, { status: 403 }));
    expect(await ask()).toMatchObject({ status: 404, json: { code: 'not_found' } });
    m.map.mockResolvedValueOnce(Response.json({ error: 'The map could not be read.' }, { status: 503 }));
    expect(await ask()).toMatchObject({ status: 503, json: { code: 'refused' } });
    m.me.suspended = true; m.map.mockClear();
    expect(await ask()).toMatchObject({ status: 404, json: { code: 'not_found' } });
    expect(m.map).not.toHaveBeenCalled();
  });
});

describe('company documents', () => {
  it('are for an Admin only', async () => {
    expect((await call('/staff/ops/docs', { op: 'file', id: m.me.id })).status).toBe(403);
    expect(m.door).not.toHaveBeenCalled();
  });
  it('checks the file in the one shared function and shows its words', async () => {
    m.me.role = 'admin';
    m.docAdd.mockResolvedValueOnce('Upload a PDF, PNG or JPEG file.');
    const bad = await call('/staff/ops/docs', { op: 'add', document: m.me.id, data: 'AAAA' });
    expect(bad.status).toBe(422); expect(bad.json.error).toBe('Upload a PDF, PNG or JPEG file.');
    m.docAdd.mockResolvedValueOnce(null);
    expect((await call('/staff/ops/docs', { op: 'add', document: m.me.id, data: 'AAAA', note: 'new lease' })).json.data).toEqual({ message: 'Saved as the new version.' });
    expect(m.docAdd).toHaveBeenLastCalledWith(m.me, expect.any(Uint8Array), m.me.id, 'new lease');
    expect((await call('/staff/ops/docs', { op: 'add', document: 'x', data: 'AAAA' })).status).toBe(404);
    expect((await call('/staff/ops/docs', { op: 'add', document: m.me.id, data: '' })).status).toBe(400);
  });
  it('serves a version\'s file under a clean name', async () => {
    m.me.role = 'admin';
    m.door.mockResolvedValue({ key: 'company-documents/a.pdf', content_type: 'application/pdf', title: 'Lease 2026!', version: 2 });
    const r = await call('/staff/ops/docs', { op: 'file', id: m.me.id });
    expect(r.json.data).toMatchObject({ type: 'application/pdf', name: 'Lease-2026-v2.pdf', data: 'AQID' });
  });
});

describe('the app\'s bug words', () => {
  it('match the kit\'s labels, which the site page shows', async () => {
    const { BUG_STATUS_LABEL, BUG_SEVERITY_LABEL } = await import('@almash/kit/bug-report');
    const app = await import('../../../../apps/cleanguys-native/src/api/staff-ops');
    expect(Object.fromEntries(app.BUG_STATUS)).toEqual(BUG_STATUS_LABEL);
    expect(Object.fromEntries(app.BUG_SEVERITY)).toEqual(BUG_SEVERITY_LABEL);
  });
});
