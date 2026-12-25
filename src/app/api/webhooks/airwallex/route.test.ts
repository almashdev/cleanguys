import { createHmac } from 'node:crypto';
import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ server: vi.fn(), refunds: vi.fn(), disputes: vi.fn() }));
vi.mock('@/lib/db', () => ({ server: m.server }));
vi.mock('@/integrations/payments', () => ({ airwallexOnly: () => ({ api: { refunds: m.refunds, disputes: m.disputes } }), payDb: {}, payments: () => ({ webhookSecret: 'test' }) }));
import { POST } from './route';

// signed the way Airwallex signs: HMAC-SHA256 of the timestamp and the raw body
const send = (name: string, id: string, secret = 'test') => {
  const body = JSON.stringify({ id: 'evt_1', name, data: { object: { id, payment_intent_id: 'int_1' } } }), at = String(Date.now());
  return POST(new Request('https://example.test/api/webhooks/airwallex', { method: 'POST', body, headers: { 'x-timestamp': at, 'x-signature': createHmac('sha256', secret).update(at + body).digest('hex') } }));
};
const calls = () => m.server.mock.calls.map((c) => c[0]);
beforeEach(() => { m.server.mockReset().mockResolvedValue('apply'); m.refunds.mockReset(); m.disputes.mockReset(); });

// the database reads these two events from p (public.server, 0034)
it('a refund event reaches the database in the shape it reads', async () => {
  m.refunds.mockResolvedValue({ items: [{ id: 'rfd_1', status: 'FAILED', amount: 25, failure_details: { message: 'closed' } }] });
  expect((await send('refund.failed', 'rfd_1')).status).toBe(200);
  expect(m.server).toHaveBeenCalledWith('kit_refund_event', { p: expect.objectContaining({ refund_id: 'rfd_1', status: 'failed', amount: 2500, intent_id: 'int_1', failure_reason: 'closed' }) });
  expect(calls()).toEqual(['kit_payment_event_claim', 'kit_refund_event', 'kit_payment_event_done']);
});
it('a chargeback event too', async () => {
  m.disputes.mockResolvedValue({ items: [{ id: 'dsp_1', status: 'REQUIRES_RESPONSE', amount: 25, reason: { type: 'fraud' }, due_at: null }] });
  expect((await send('payment_dispute.requires_response', 'dsp_1')).status).toBe(200);
  expect(m.server).toHaveBeenCalledWith('kit_dispute_event', { p: expect.objectContaining({ dispute_id: 'dsp_1', status: 'needs_response', amount: 2500, intent_id: 'int_1', reason: 'fraud' }) });
});
it('one Airwallex cannot find is released and asked for again', async () => {
  m.refunds.mockResolvedValue({ items: [] });
  expect((await send('refund.failed', 'rfd_9')).status).toBe(500);
  expect(calls()).toEqual(['kit_payment_event_claim', 'kit_payment_event_release']);
});
it('a wrong signature changes nothing', async () => {
  expect((await send('refund.failed', 'rfd_1', 'other')).status).toBe(400);
  expect(m.server).not.toHaveBeenCalled();
});
