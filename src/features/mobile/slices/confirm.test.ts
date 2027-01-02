import { beforeEach, describe, expect, it, vi } from 'vitest';

const used = vi.hoisted(() => new Set<string>());
vi.mock('@/lib/env', () => ({ env: { sessionSecret: () => 'c'.repeat(40) } }));
vi.mock('@/lib/db', () => ({ server: vi.fn(async (_n: string, p: { jti: string }) => ({ fresh: used.has(p.jti) ? false : (used.add(p.jti), true) })) }));

import { CONFIRM_STALE, CONFIRM_USED, confirmStep, echo, fieldsHash, openConfirm, sealConfirm, typedCents } from './confirm';

const ME = '0b9c1f7e-6f5f-4c52-8d2f-5d9f0b7a1c11';
const base = { action: 'askRefund', staff: ME, value: '25.00', words: 'Ask for a refund of $25.00 to the client?' };
const json = async (r: Response | null) => (r ? ((await r.json()) as { ok: boolean; data?: { confirm?: { amount: string; confirm_id: string } }; error?: string }) : null);
beforeEach(() => used.clear());

describe('the confirm step of a money action', () => {
  it('answers the words and a confirm id first, and changes nothing', async () => {
    const r = await json(await confirmStep({ ...base, params: { job_id: 'j', amount: '25' } }));
    expect(r?.data?.confirm?.amount).toBe('25.00');
    expect(openConfirm(r?.data?.confirm?.confirm_id)).toMatchObject({ a: 'askRefund', s: ME, v: '25.00' });
  });
  it('lets the confirmed call through once; a double tap is refused', async () => {
    const id = (await json(await confirmStep({ ...base, params: { job_id: 'j', amount: '25' } })))!.data!.confirm!.confirm_id;
    const again = { job_id: 'j', amount: '25', confirm: true, confirm_id: id, confirm_amount: '25.00' };
    expect(await confirmStep({ ...base, params: again })).toBeNull();
    const second = await confirmStep({ ...base, params: again });
    expect(second?.status).toBe(409); expect((await json(second))?.error).toBe(CONFIRM_USED);
  });
  it('refuses a confirm without the amount echoed, with another amount, other fields, another person or action', async () => {
    const id = (await json(await confirmStep({ ...base, params: { job_id: 'j', amount: '25' } })))!.data!.confirm!.confirm_id;
    const c = { job_id: 'j', amount: '25', confirm: true, confirm_id: id };
    for (const o of [
      { ...base, params: c },
      { ...base, params: { ...c, confirm_amount: '2500.00' } },
      { ...base, value: '30.00', params: { ...c, confirm_amount: '30.00' } },
      { ...base, params: { ...c, job_id: 'other', confirm_amount: '25.00' } },
      { ...base, staff: 'someone-else', params: { ...c, confirm_amount: '25.00' } },
      { ...base, action: 'recordPayment', params: { ...c, confirm_amount: '25.00' } },
      { ...base, params: { ...c, confirm_id: `${id}x`, confirm_amount: '25.00' } }
    ]) {
      const r = await confirmStep(o);
      expect(r?.status).toBe(409); expect((await json(r))?.error).toBe(CONFIRM_STALE);
    }
    expect(used.size).toBe(0);
  });
  it('runs out after 5 minutes', () => {
    expect(openConfirm(sealConfirm({ action: 'a', staff: ME, value: '1.00', params: {} }, Math.floor(Date.now() / 1000) - 301))).toBeNull();
  });
  it('binds the fields, not the confirm fields', () => {
    expect(fieldsHash({ b: 1, a: 2 })).toBe(fieldsHash({ a: 2, b: 1, confirm: true, confirm_id: 'x', confirm_amount: '1' }));
    expect(fieldsHash({ a: 2 })).not.toBe(fieldsHash({ a: 3 }));
  });
  it('reads typed dollars', () => {
    expect(typedCents('25')).toBe(2500); expect(typedCents('$1,130.50')).toBe(113050); expect(typedCents('12,50')).toBe(1250); expect(typedCents('$1,250')).toBe(125000); expect(typedCents('0')).toBeNull(); expect(typedCents('ten')).toBeNull();
    expect(echo(113050)).toBe('1130.50');
  });
});
