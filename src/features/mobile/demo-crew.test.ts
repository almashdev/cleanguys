import { beforeEach, describe, expect, it, vi } from 'vitest';

// The reviewer's made-up company (0281), walked as a reviewer does through the app's real routes. `server` stands for the database:
// it knows the three demo calls and answers every other crew call "Sign in again", as the real one does for a demo sign-in.
const db = vi.hoisted(() => ({ state: {} as Record<string, unknown>, open: true, asked: [] as string[] }));
vi.mock('@/lib/db', () => {
  class Refusal extends Error {}
  return { Refusal, server: vi.fn(async (name: string, p: Record<string, unknown>) => {
    db.asked.push(name);
    if (name === 'rate_check') return { ok: true };
    if (name === 'crew_demo_begin') return p.code_sha256 === db.state.code ? { ok: true, days: 30 } : { ok: false };
    if (name === 'crew_demo_state' && db.open) { if (p.state) db.state.kept = p.state; return db.state.kept ?? {}; }
    if (name === 'crew_demo_end') { db.open = false; return { ok: true, n: 1 }; }
    throw new Refusal('Sign in again to continue.');
  }) };
});
vi.mock('@/integrations/esign', () => ({ documents: () => ({ get: async () => null }) }));
vi.mock('@/features/learn/server', () => ({ learn: { publicGuide: async () => null } }));
vi.mock('@/integrations/payments', () => ({ paymentsReady: () => true }));
vi.mock('@/server/request', async (orig) => ({ ...(await orig<object>()), rateKey: async () => 'k', rateKeyOf: async () => 'k', rateHit: async () => true }));

import { GET, POST } from '@/app/api/m/v1/[...path]/route';
import { demoCodeHash, newDemoCode } from '@/server/demo-crew';
import { MODULES } from './slices';
import { MOBILE_ROUTES, demoToken, bearerToken } from './contract';
import { DEMO_COPY, DEMO_IDS, DEMO_WRITES, demoAnswer } from './demo-crew';

const TOKEN = `cgd_${'d'.repeat(43)}`;
const ask = async (method: 'GET' | 'POST', path: string, body: unknown = {}, token: string | null = TOKEN) => {
  const req = new Request(`https://x.test/api/m/v1${path}`, { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), 'content-type': 'application/json' }, ...(method === 'POST' ? { body: JSON.stringify(body) } : {}) });
  const r = await (method === 'GET' ? GET : POST)(req, { params: Promise.resolve({ path: path.slice(1).split('?')[0]!.split('/') }) });
  return { status: r.status, json: (await r.json()) as any };
};
const ALL = [...MOBILE_ROUTES, ...MODULES.flatMap((m) => m.routes)].filter((r) => r.auth === 'crew');
beforeEach(() => { db.state = {}; db.open = true; db.asked.length = 0; });

describe('a reviewer in the made-up company', () => {
  it('gets in with the code, however it is typed, and not with another', async () => {
    const code = newDemoCode(); expect(code).toMatch(/^[A-HJKMNP-Z2-9]{4}(-[A-HJKMNP-Z2-9]{4}){2}$/);
    db.state.code = demoCodeHash(code);
    const r = await ask('POST', '/auth/crew/code', { code: code.toLowerCase().replace(/-/g, ' ') }, null);
    expect(r.status).toBe(200); expect(demoToken(`Bearer ${r.json.data.token}`)).toHaveLength(43); expect(bearerToken(`Bearer ${r.json.data.token}`, 'crew')).toBeNull();
    expect((await ask('POST', '/auth/crew/code', { code: newDemoCode() }, null)).json.error).toBe(DEMO_COPY.wrong);
    expect((await ask('POST', '/auth/crew/code', { code: 'short' }, null)).status).toBe(401);
  });
  it('opens every page of the crew app, and only the demo state is read', async () => {
    for (const p of ['/crew/home', '/crew/jobs', '/crew/dashboard', '/crew/account', '/crew/jobs-page', `/crew/job-page/${DEMO_IDS.today}`, `/crew/job-page/${DEMO_IDS.offered}`, `/crew/jobs/${DEMO_IDS.paid}`, '/crew/earnings', '/crew/statements', '/crew/calendar', '/crew/notice-choices', '/crew/site'])
      expect([p, (await ask('GET', p)).status]).toEqual([p, 200]);
    const g = await ask('POST', '/crew/glance', { token: 't'.repeat(40), platform: 'ios' });
    expect(g.status).toBe(200); expect(g.json.data.view.board).toBeTruthy();
    expect([...new Set(db.asked)]).toEqual(['crew_demo_state']);
  });
  it('takes the offer, works the job of today and sees it in its earnings', async () => {
    expect((await ask('GET', '/crew/dashboard')).json.data.offers).toHaveLength(1);
    expect((await ask('POST', `/crew/offers/${DEMO_IDS.offer}/reply`, { answer: 'accept' })).status).toBe(200);
    expect((await ask('POST', `/crew/offers/${DEMO_IDS.offer}/reply`, { answer: 'accept' })).json.error).toContain('no longer open');
    const home = (await ask('GET', '/crew/dashboard')).json.data; expect(home.offers).toHaveLength(0); expect(home.upcoming).toHaveLength(2);
    const id = DEMO_IDS.today, job = async () => (await ask('GET', `/crew/job-page/${id}`)).json.data.job;
    expect((await ask('POST', `/crew/jobs/${id}/status`, { status: 'completed' })).status).toBe(422);
    expect((await ask('POST', `/crew/jobs/${id}/status`, { status: 'in_progress' })).status).toBe(200);
    expect((await ask('POST', `/crew/jobs/${id}/clock`, { action: 'in' })).status).toBe(200); expect((await job()).clocked_in).toBeTruthy();
    expect((await ask('POST', `/crew/jobs/${id}/checklist`, { ticked: ['0', '1', '99'] })).status).toBe(200); expect((await job()).ticked).toEqual({ 0: true, 1: true });
    expect((await ask('POST', `/crew/jobs/${id}/note`, { body: 'All fine here' })).status).toBe(200); expect((await job()).job_notes[0].body).toBe('All fine here');
    expect((await ask('POST', `/crew/jobs/${id}/issue`, { kind: 'weather', body: 'Light rain' })).status).toBe(200);
    expect((await ask('POST', `/crew/jobs/${id}/status`, { status: 'completed' })).status).toBe(200);
    const done = await job(); expect(done.status).toBe('completed'); expect(done.clocked_in).toBeNull(); expect(done.minutes).toBeGreaterThan(0); expect(done.issues).toHaveLength(1);
    const e = (await ask('GET', '/crew/earnings')).json.data; expect(e.totals).toEqual({ waiting: 32000 + 24000, sent: 32000, tips: 2000 });
    expect([...new Set(db.asked)]).toEqual(['crew_demo_state']);
  });
  it('is refused in plain words on every other write, before any real code runs', async () => {
    for (const r of ALL.filter((x) => x.method === 'POST' && !DEMO_WRITES.has(x.path) && !['/crew/sign-out', '/crew/delete', '/crew/push/remove', '/crew/jobs/:id/photos'].includes(x.path))) {
      const a = await ask('POST', r.path.replace(':id', DEMO_IDS.today));
      expect([r.path, a.status, a.json.error]).toEqual([r.path, 422, DEMO_COPY.notKept]);
    }
    expect([...new Set(db.asked)]).toEqual(['crew_demo_state']);
  });
  it('takes a photo and keeps nothing, so Job done is not held back', async () => {
    expect((await ask('POST', `/crew/jobs/${DEMO_IDS.today}/photos`)).json.data.upload).toMatch(/^[0-9a-f-]{36}$/); expect(db.state.kept).toBeUndefined();
  });
  it('closes the company and is out', async () => {
    expect((await ask('POST', '/crew/delete', { confirm: 'no' })).status).toBe(422);
    expect((await ask('POST', '/crew/delete', { confirm: 'DELETE' })).json.data.message).toBe(DEMO_COPY.left);
    expect((await ask('GET', '/crew/dashboard')).status).toBe(401);
  });
  it('is nobody on the other sides of the app', async () => {
    for (const p of ['/me', '/staff/me', '/voice']) expect([p, (await ask('GET', p)).status]).toEqual([p, 401]);
  });
  it('keeps the day in Toronto late in the evening', () => {
    const home = demoAnswer('sub_home', {}, {}, new Date('2027-01-03T03:30:00Z')).data as { today: Array<{ date: string }> };
    expect(home.today[0]!.date).toBe('2027-01-02');
  });
});
