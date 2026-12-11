import 'server-only';
import { sharedRead } from '@almash/kit/db';
import { server } from '@/lib/db';
import { POLICY_FALLBACK, type Policy } from '@/features/site-pages/policy';

/** The cancellation numbers the database applies; the fallback while it cannot be read (build time, an outage). */
export async function policy(): Promise<Policy> {
  if (process.env.NEXT_PHASE === 'phase-production-build' || !process.env.DATABASE_URL) return POLICY_FALLBACK;
  try { return { ...POLICY_FALLBACK, ...(await sharedRead('cancel_policy', () => server<Partial<Policy>>('cancel_policy'))) }; } catch { return POLICY_FALLBACK; }
}
