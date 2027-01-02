'use server';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { ADMIN_COPY } from '@/features/admin/copy';
import { demoCodeHash, newDemoCode } from '@/server/demo-crew';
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

/** A code for an app store's reviewer (0281), shown in the answer and nowhere else; only its hash is kept. */
export async function makeDemoCode(): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  const code = newDemoCode();
  try { await door(s, 'admin_do', 'crew_demo_make', { code_sha256: demoCodeHash(code) }); } catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath('/admin/fleets');
  return { ok: true, message: ADMIN_COPY.demo.made(code) };
}
export async function stopDemoCode(_: ActionState, f: FormData): Promise<ActionState> {
  const s = await staff();
  if (!s) return { ok: false, message: 'Your session has ended. Sign in again.' };
  try { await door(s, 'admin_do', 'crew_demo_stop', { id: String(f.get('id') ?? '') }); } catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath('/admin/fleets');
  return { ok: true, message: ADMIN_COPY.demo.stopped };
}
