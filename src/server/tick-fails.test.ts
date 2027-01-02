import { afterEach, describe, expect, it, vi } from 'vitest';

// A job whose one step failed must say so (0188): three failures in a row tell the Admins, "finished" tells nobody.
vi.hoisted(() => Object.assign(process.env, { HUB_INTERNAL_URL: 'https://hub.example.test', HUB_KEY_ID: 'k', HUB_KEY_SECRET: 's' }));
const calls: Array<{ name: string; p: unknown }> = [];
let answers: Record<string, unknown> = {};
vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', async (real) => ({ ...(await real<object>()), server: async (name: string, p: unknown) => { calls.push({ name, p }); return answers[name]; } }));
vi.mock('@/integrations/weather', () => ({ forecast: async () => { throw new Error('no answer'); } }));
vi.mock('./facts', () => ({ facts: async () => ({ business_name: 'CleanGuys', support_phone: '', support_email: '', legal_name: '', mailing_address: '', tagline: '' }) }));
const { JOBS, fakeMail, lineSays, readWeather, sendOutbox, sendTexts } = await import('./tick');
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

describe('texts to a lead who left only a phone number (0242)', () => {
  const since = '2027-01-04T15:00:00.000Z', ev = (o: object) => ({ channel: 'text', direction: 'out', at: '2027-01-04T17:00:00.000Z', duration: null, ...o });
  it('reads from the shared line who spoke, and whether our text stands there', () => {
    expect(lineSays([], { since, first_at: null })).toEqual({ heard: '', seen: false });
    const ours = [{ body: 'Hi Ana, thank you for asking.', at: '2027-01-04T16:58:00.000Z' }], sent = ev({ body: 'Hi Ana, thank you for asking.\n- CleanGuys\nReply STOP to stop marketing texts.' });
    expect(lineSays([sent], { since, first_at: '2027-01-04T16:30:00.000Z', ours })).toEqual({ heard: '', seen: true });
    expect(lineSays([ev({ body: null })], { since, first_at: null, ours }).heard).toBe('');   // the line gives no words: the time says it is ours
    expect(lineSays([ev({ direction: 'in' })], { since, first_at: null }).heard).toBe('them');
    expect(lineSays([ev({ direction: 'in', at: '2027-01-01T10:00:00.000Z' })], { since, first_at: null }).heard).toBe('');   // from before they asked
    expect(lineSays([ev({ channel: 'call', duration: 40 })], { since, first_at: null }).heard).toBe('us');
    expect(lineSays([ev({ channel: 'call', duration: 0 })], { since, first_at: null }).heard).toBe('');
    // a colleague texted from the line itself: the texts by themselves stop
    expect(lineSays([sent, ev({ body: 'Hi Ana, it is Dana. Shall I come by on Friday?' })], { since, first_at: null, ours }).heard).toBe('us');
    expect(lineSays([ev({ body: 'Hi, it is Dana.', at: '2027-01-01T10:00:00.000Z' })], { since, first_at: null, ours: [] }).heard).toBe('');
  });
  it('the line does not answer: no text, and the run says so', async () => {
    answers = { lead_texts_due: [{ lead_id: 'l1', phone: '+15550100171', step: 1, since, first_at: null }] };
    vi.stubGlobal('fetch', async () => new Response('', { status: 503 }));
    await expect(run('lead_texts')).rejects.toThrow('Texts to leads wait');
    expect(calls.map((c) => c.name)).toEqual(['lead_texts_due']);
  });
  it('words no colleague wrote leave as a notice that can wait, a reply keeps its name', async () => {
    const sent: Array<Record<string, unknown>> = [];
    vi.stubGlobal('fetch', async (_: string, o: RequestInit) => { sent.push(JSON.parse(String(o.body))); return Response.json({ data: { id: 'x' } }); });
    const t = { to_phone: '+15550100171', template: null, vars: {}, thread_id: 't1' };
    answers = { text_claim: [{ ...t, id: '1', body: 'Hi', signed_by: null }, { ...t, id: '2', body: 'Hello', signed_by: 'Dana' }] };
    expect((await sendTexts()).sent).toBe(2);
    expect(sent[0]).toMatchObject({ kind: 'marketing', urgent: false }); expect(sent[0]).not.toHaveProperty('signed_by');
    expect(sent[1]).toMatchObject({ kind: 'transactional', signed_by: 'Dana' });
  });
});
