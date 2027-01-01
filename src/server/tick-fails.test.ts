import { afterEach, describe, expect, it, vi } from 'vitest';

// A job whose one step failed must say so (0188): three failures in a row tell the Admins, "finished" tells nobody.
const calls: Array<{ name: string; p: unknown }> = [];
let answers: Record<string, unknown> = {};
vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', async (real) => ({ ...(await real<object>()), server: async (name: string, p: unknown) => { calls.push({ name, p }); return answers[name]; } }));
vi.mock('@/integrations/weather', () => ({ forecast: async () => { throw new Error('no answer'); } }));
vi.mock('./facts', () => ({ facts: async () => ({ business_name: 'CleanGuys', support_phone: '', support_email: '', legal_name: '', mailing_address: '', tagline: '' }) }));
const { JOBS, fakeMail, readWeather, sendOutbox } = await import('./tick');
const run = (name: string) => JOBS.find((j) => j.name === name)!.run(new Date());
const row = (id: string) => ({ id, to_address: `${id}@example.test`, subject: '', html: '', body_text: '', category: 'transactional', attempts: 0, unsubscribe_url: null, template: 'client_quote_ready', vars: {}, reply_to: null, site_id: null });
const claim = (...ids: string[]) => ({ rows: ids.map(row), suppressed: [], unsubscribed: [], ses_used_today: 0, resend_used_today: 0,
  settings: { from_name: 'CleanGuys', from_address: 'hello@example.test', ses_enabled: true, transactional_fallback: false, ses_daily_cap: 100, resend_daily_cap: 0, quiet_from: 21, quiet_until: 8 } });
afterEach(() => { calls.length = 0; answers = {}; vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('a job that did nothing says so', () => {
  it('email: the reason of the provider, after the outcome is stored', async () => {
    answers = { outbox_claim: claim('a') };
    vi.spyOn(fakeMail, 'send').mockResolvedValue({ ok: false, error: 'account paused', permanent: false } as never);
    await expect(sendOutbox()).rejects.toThrow(/No email left: .*account paused/);
    expect(calls.map((c) => c.name)).toContain('outbox_result');
  });
  it('email: one that leaves is a good run, and so is an empty queue', async () => {
    answers = { outbox_claim: claim('a') };
    expect((await sendOutbox()).sent).toBe(1);
    answers = { outbox_claim: { ...claim(), rows: [] } };
    expect((await sendOutbox()).sent).toBe(0);
    answers = { outbox_claim: { ...claim(), rows: [], refused: 'account paused' } };
    await expect(sendOutbox()).rejects.toThrow('No email left: account paused');
  });
  it('email: a service that is off or at its cap says so, and the reason is kept with the mail', async () => {
    const c = claim('a'); answers = { outbox_claim: { ...c, settings: { ...c.settings, ses_enabled: false } } };
    await expect(sendOutbox()).rejects.toThrow('No email left: the email service is off');
    expect(JSON.stringify(calls.find((k) => k.name === 'outbox_result')?.p)).toContain('at its limit for the day');
  });
  it('IndexNow: refused is a failure, stored first', async () => {
    answers = { indexnow_claim: { origin: 'https://example.test', urls: ['https://example.test/'] } };
    let sent: { key?: string; keyLocation?: string } = {};
    vi.stubGlobal('fetch', async (_: string, o: RequestInit) => { sent = JSON.parse(String(o.body)); return new Response('', { status: 403 }); });
    await expect(run('indexnow')).rejects.toThrow('IndexNow: answered 403');
    expect(sent).toMatchObject({ key: 'example-test-indexnow', keyLocation: 'https://example.test/indexnow.txt' });
    expect(calls.at(-1)).toMatchObject({ name: 'indexnow_result', p: { ok: false } });
  });
  it('the forecast: no answer is a failure', async () => {
    answers = { weather_begin: { west: -80, south: 43, east: -79, north: 44 } };
    await expect(readWeather()).rejects.toThrow('no answer');
  });
});
