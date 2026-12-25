import { beforeEach, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({ grace: false, calls: [] as string[] }));
vi.mock('next/cache', () => ({ revalidatePath: () => undefined }));
vi.mock('@/server/session', () => ({ staff: async () => ({ id: 's', aal: 'aal2', role: 'finance', grace: state.grace }) }));
vi.mock('@/lib/db', () => ({ showable: (e: Error) => e.message, door: async (_: unknown, _call: string, name: string) => { state.calls.push(name); return {}; } }));
vi.mock('@/lib/env', () => ({ env: { slug: 'cleanguys' } }));
import { prepareReferralPayout } from './referrals';

const form = () => { const f = new FormData(); f.set('id', '11111111-1111-4111-8111-111111111111'); f.set('cents', '5000'); return f; };
beforeEach(() => { state.calls = []; });

it('a referral payout waits while the sign-in service does not answer, like every money action', async () => {
  state.grace = true;
  expect(await prepareReferralPayout({ ok: true, message: '' }, form())).toMatchObject({ ok: false });
  expect(state.calls).toEqual([]);
  state.grace = false;
  expect(await prepareReferralPayout({ ok: true, message: '' }, form())).toMatchObject({ ok: true });
  expect(state.calls).toEqual(['referral_payout']);
});
