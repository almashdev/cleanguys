import { beforeEach, expect, it, vi } from 'vitest';
const m = vi.hoisted(() => ({ server: vi.fn(), refunds: vi.fn(), disputes: vi.fn(), hook: vi.fn() }));
vi.mock('@/lib/db', () => ({ server: m.server }));
vi.mock('@/integrations/payments', () => ({ airwallexOnly: () => ({ api: { refunds: m.refunds, disputes: m.disputes } }), payDb: {}, payments: () => ({ webhookSecret: 'test' }) }));
vi.mock('@almash/kit/payments', () => ({ airwallexWebhook: m.hook, paymentEventCalls: () => [], settlePayLink: vi.fn() }));
vi.mock('@almash/kit/plans/run', () => ({ planPaid: vi.fn() }));
import { POST } from './route';

const send = (name: string, id: string) => { m.hook.mockResolvedValue({ ok: true, eventId: 'airwallex:e1', event: null, other: { name, object: { id, payment_intent_id: 'int_1' } } });
  return POST(new Request('https://example.test/api/webhooks/airwallex', { method: 'POST', body: '{}' })); };
beforeEach(() => { m.server.mockReset().mockResolvedValue('apply'); });

// the database reads these two events from p (public.server, 0034)
it('a refund event reaches the database in the shape it reads', async () => {
  m.refunds.mockResolvedValue({ items: [{ id: 'rfd_1', status: 'FAILED', amount: 25, failure_details: { message: 'closed' } }] });
  expect((await send('refund.failed', 'rfd_1')).status).toBe(200);
  expect(m.server).toHaveBeenCalledWith('kit_refund_event', { p: { refund_id: 'rfd_1', status: 'failed', amount: 2500, intent_id: 'int_1', charge_id: null, failure_reason: 'closed' } });
});
it('a chargeback event too', async () => {
  m.disputes.mockResolvedValue({ items: [{ id: 'dsp_1', status: 'REQUIRES_RESPONSE', amount: 25, reason: { type: 'fraud' }, due_at: null }] });
  expect((await send('payment_dispute.requires_response', 'dsp_1')).status).toBe(200);
  expect(m.server).toHaveBeenCalledWith('kit_dispute_event', { p: expect.objectContaining({ dispute_id: 'dsp_1', status: 'requires_response', amount: 2500, intent_id: 'int_1' }) });
});
