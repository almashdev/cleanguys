import 'server-only';
import { createLensIngest, createLensStaff, type LensRpc } from '@almash/kit/lens/server';
import { door, server } from '@/lib/db';
import { env } from '@/lib/env';
import { LENS_SKIP } from '@/lib/lens-skip';
import { rateKey } from './request';
import { staff } from './session';

// Lens (REQ-103, kit 0.41.1): the recorder's route and the staff route. The recorder reaches the database through
// public.server, staff through the door (staff_read:lens, staff_do:lens: Admin and Sales, second step checked there).
// A client, subcontractor, investor or staff cookie means a signed-in person: clicks only, no page copy, never watched live.
const SIGNED = /^(sb-[a-z0-9]+-auth-token(\.\d+)?|(__Host-)?cg_sub|__Host-cleanguys_sso|cleanguys_staff|(__Host-)?cleanguys-investor)=/;
const signedIn = (req: Request) => (req.headers.get('cookie') ?? '').split(/;\s*/).some((c) => SIGNED.test(c));
const ingestRpc: LensRpc = async <T,>(fn: string, a: Record<string, unknown>) =>
  (fn === 'lens_ingest' ? server<T>('lens_ingest', a.p as Record<string, unknown>) : server<T>('lens_state', {}));
export const lensIngest = createLensIngest({ rpc: ingestRpc, visitor: async (req) => rateKey(req.headers), signedIn, skip: LENS_SKIP, allowHeadless: env.allowHeadless });

/** The staff route for this request's signed-in Admin or Sales member. */
export async function lensStaff() {
  const s = await staff();
  const ok = s && !s.suspended && s.aal === 'aal2' && (s.role === 'admin' || s.role === 'sales') ? s : null;
  const rpc: LensRpc = async <T,>(fn: string, a: Record<string, unknown>) =>
    door<T>(ok!, fn === 'lens_read' ? 'staff_read' : 'staff_do', 'lens', { name: a.p_name, p: a.p });
  return createLensStaff({ rpc, staff: async () => (ok ? { id: ok.id, aal: ok.aal } : null), stale: lensIngest.stale });
}
