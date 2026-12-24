import { describe, expect, it } from 'vitest';
import { stuckPayout, type StuckPayout } from './payouts';

const f: StuckPayout = { id: 'x', reference: 'CG-1', company: 'Maple Crew', amount_cents: 48000, error: 'five tries', status: 'failed', request_id: null, transfer_id: null };
describe('the ticks of a payout that did not go', () => {
  it('a payout Airwallex never had needs none', () => expect(stuckPayout(f)).toMatchObject({ release: true, releaseTick: null, cancelTick: null }));
  it('a tried one shows its request id and needs a look before a cancel only', () => {
    const r = stuckPayout({ ...f, request_id: 'payout_1' });
    expect(r).toMatchObject({ release: true, releaseTick: null, cancelTick: 'I looked in Airwallex and there is no transfer' });
    expect(r.line).toContain('payout_1');
    expect(stuckPayout({ ...f, status: 'pending', request_id: 'payout_1' }).release).toBe(false);
  });
  it('one Airwallex did not approve needs the transfer cancelled there for both', () => {
    const t = 'I cancelled transfer tr_1 in Airwallex';
    expect(stuckPayout({ ...f, status: 'sent', request_id: 'payout_1', transfer_id: 'tr_1' })).toMatchObject({ release: true, releaseTick: t, cancelTick: t });
  });
});
