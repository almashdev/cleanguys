'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ADMIN_COPY } from '@/features/admin/copy';
import { door, showable } from '@/lib/db';
import type { ActionState } from '@/server/actions/staff';
import { staff } from '@/server/session';

// Two accounts of one client become one, or are two again (0247). The database checks the Admin and the preview that was read.
const s = (f: FormData, k: string) => String(f.get(k) ?? '').slice(0, 64);
export async function mergeAccounts(_: ActionState, f: FormData): Promise<ActionState> {
  const me = await staff();
  if (!me) return { ok: false, message: 'Your session has ended. Sign in again.' };
  try { await door(me, 'admin_do', 'account_merge', { keep: s(f, 'keep'), gone: s(f, 'gone'), fingerprint: s(f, 'fingerprint') }); } catch (e) { return { ok: false, message: showable(e) }; }
  redirect('/admin/merge?done=1');
}
export async function undoMerge(_: ActionState, f: FormData): Promise<ActionState> {
  const me = await staff();
  if (!me) return { ok: false, message: 'Your session has ended. Sign in again.' };
  try { await door(me, 'admin_do', 'account_merge_undo', { id: s(f, 'id') }); } catch (e) { return { ok: false, message: showable(e) }; }
  revalidatePath('/admin/merge');
  return { ok: true, message: ADMIN_COPY.merge.undone };
}
