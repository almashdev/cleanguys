import { AirwallexError } from '@almash/kit/payments';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ refund: vi.fn(), server: vi.fn(), door: vi.fn() }));
vi.mock('@/integrations/payments', () => ({ payments: () => ({ adapter: { refund: m.refund } }) }));
vi.mock('@/lib/db', () => ({ server: m.server, door: m.door }));
import { giveBackGiftCard } from './gift-refund';
import { refusedForCertain, sendRefund } from './refund';

const ready = { ready: true, ask_id: 'a1', intent_id: 'int_1', charge_id: null, amount_cents: 2500, reference: 'CG-1', key: 'refund:a1' };
const out = { id: 'rfd_1', status: 'pending', amountCents: 2500, failureReason: null };
beforeEach(() => { m.refund.mockReset(); m.server.mockReset().mockResolvedValue({ ok: true }); m.door.mockReset(); });

describe('a job refund', () => {
  it('is recorded with the processor id', async () => {
    m.refund.mockResolvedValue(out);
    expect(await sendRefund(ready)).toEqual({ ok: true, message: 'Refund sent. The client gets an email.' });
    expect(m.refund).toHaveBeenCalledWith(expect.objectContaining({ idempotencyKey: 'refund:a1', amountCents: 2500 }));
    expect(m.server).toHaveBeenCalledWith('refund_result', expect.objectContaining({ id: 'a1', ok: true, open: false, refund: expect.objectContaining({ refund_id: 'rfd_1', status: 'pending', amount: 2500 }) }));
  });
  it('stays open when the answer is lost', async () => {
    m.refund.mockRejectedValue(new TypeError('fetch failed'));
    const r = await sendRefund(ready);
    expect(r.ok).toBe(false); expect(r.message).toContain('Check again');
    expect(m.server).toHaveBeenCalledWith('refund_result', { id: 'a1', ok: false, open: true, error: 'fetch failed' });
  });
  it('is never marked failed when our own database fails after a good refund', async () => {
    m.refund.mockResolvedValue(out); m.server.mockRejectedValue(new Error('no connection'));
    expect((await sendRefund(ready)).message).toContain('was sent but not saved here yet');
    expect(m.server).toHaveBeenCalledTimes(1);
  });
  it('is failed when the processor says no', async () => {
    m.refund.mockRejectedValueOnce(new AirwallexError(400, 'validation_error', 'The card is closed'));
    expect((await sendRefund(ready)).message).toBe('The refund did not go through: The card is closed.');
    expect(m.server).toHaveBeenLastCalledWith('refund_result', { id: 'a1', ok: false, open: false, error: 'The card is closed' });
    m.refund.mockResolvedValueOnce({ ...out, status: 'failed', failureReason: 'closed' });
    expect((await sendRefund(ready)).ok).toBe(false);
    expect(m.server).toHaveBeenLastCalledWith('refund_result', expect.objectContaining({ ok: false, open: false, refund: expect.objectContaining({ status: 'failed', failure_reason: 'closed' }) }));
  });
  it('knows a certain no from an unclear answer', () => {
    expect([new AirwallexError(422, null, 'x'), new Error('Refund amount is greater than the charge.')].map(refusedForCertain)).toEqual([true, true]);
    expect([new AirwallexError(500, null, 'x'), new AirwallexError(401, null, 'x'), new AirwallexError(429, null, 'x'), new AirwallexError(400, 'duplicate_request', 'x'), new TypeError('x'),
      new DOMException('x', 'TimeoutError'), Object.assign(new Error('x'), { code: 'ECONNRESET' }), new Error('x', { cause: 'y' }), 'x'].map(refusedForCertain)).toEqual(Array(9).fill(false));
  });
});

describe('a voided gift card', () => {
  const me = { id: 's', aal: 'aal2' } as never;
  it('records a failed refund too, so the next try has a new key', async () => {
    m.door.mockResolvedValue({ ready: true, intent_id: 'int_2', amount_cents: 7500, reference: 'GC-1', key: 'gift-give-back:g:0' });
    m.refund.mockResolvedValue({ id: 'rfd_2', status: 'failed', amountCents: 7500, failureReason: 'closed' });
    expect((await giveBackGiftCard(me, 'g')).message).toBe('The refund did not go through: closed.');
    expect(m.server).toHaveBeenCalledWith('kit_refund_event', { p: expect.objectContaining({ refund_id: 'rfd_2', status: 'failed' }) });
  });
  it('says so when the answer is lost', async () => {
    m.door.mockResolvedValue({ ready: true, intent_id: 'int_2', amount_cents: 7500, reference: 'GC-1', key: 'k' });
    m.refund.mockRejectedValue(new TypeError('fetch failed'));
    expect((await giveBackGiftCard(me, 'g')).message).toContain('never sent twice');
    expect(m.server).not.toHaveBeenCalled();
  });
});
