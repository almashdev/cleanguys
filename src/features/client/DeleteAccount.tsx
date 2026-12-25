'use client';
import { forget } from '@/features/uploads/boxes';
import { deleteAccount } from '@/server/actions/client';
import type { ClientState } from '@/server/actions/client';
import { ClientForm } from './ClientForm';
import { field, labelCls } from './fields';

/** Deletes the account. Photos still waiting on this device go first. */
async function gone(s: ClientState, f: FormData): Promise<ClientState> {
  if (String(f.get('confirm') ?? '').trim().toLowerCase() === 'delete') await forget('client', 'request');
  return deleteAccount(s, f);
}
export function DeleteAccount() {
  return <ClientForm action={gone} label="Delete my account" tone="quiet"><label className={labelCls}>Type DELETE to confirm<input name="confirm" autoComplete="off" className={field} /></label></ClientForm>;
}
