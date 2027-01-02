'use server';
import { redirect } from 'next/navigation';
import { door, showable } from '@/lib/db';
import type { ActionState } from '@/server/actions/staff';
import { staff } from '@/server/session';
import { newView, setViewCookie } from '@/server/view-as';

/** An Admin opens an account to look at it (0245): read only, with an end, and in the audit log. */
export async function seeAccount(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  const kind = String(f.get('kind') ?? ''), { key, hash } = newView();
  try {
    const v = await door<{ ends_at: string }>(s, 'admin_do', 'view_as_start', { kind, id: String(f.get('id') ?? ''), token_sha256: hash, sid: s.sid });
    await setViewCookie(key, v.ends_at);
  } catch (e) { return { ok: false, message: showable(e) }; }
  redirect(kind === 'crew' ? '/subcontractor' : '/account');
}
