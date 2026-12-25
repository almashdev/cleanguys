import { beforeEach, expect, it, vi } from 'vitest';

// REQ-120: alerts refused for our keys fail the push job, after the outcomes are recorded and on a quiet minute too.
const m = vi.hoisted(() => ({ rows: [] as Array<{ id: number }>, why: null as string | null, calls: [] as string[] }));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/db', () => ({ server: async (name: string) => { m.calls.push(name); return name === 'push_due' ? { rows: m.rows } : {}; } }));
vi.mock('@/integrations/push', () => ({ pushSender: () => ({ send: async () => ({ outcome: 'sent' }) }) }));
vi.mock('@almash/kit/push', () => ({ phoneAlertsRefused: () => m.why }));
import { runPush } from './push';

beforeEach(() => { m.rows = []; m.why = null; m.calls = []; });
it('sends what is due', async () => {
  m.rows = [{ id: 1 }];
  expect(await runPush()).toEqual({ sent: 1 });
  expect(m.calls).toEqual(['push_due', 'push_result']);
});
it('says that our keys are refused, with the outcomes recorded first', async () => {
  m.rows = [{ id: 1 }]; m.why = 'Apple refuses alerts to iPhones';
  await expect(runPush()).rejects.toThrow('Apple refuses alerts to iPhones');
  expect(m.calls).toEqual(['push_due', 'push_result']);
});
it('says it on a minute with nothing due too', async () => {
  m.why = 'Firebase refuses our key';
  await expect(runPush()).rejects.toThrow('Firebase refuses our key');
});
