'use server';
import { revalidatePath } from 'next/cache';
import { server } from '@/lib/db';
import { busy, said, SLOW, TOKEN } from '@/server/pay-link';
import type { ClientState } from '@/server/actions/client';

/** A crew company finder hands over a company on their own page (0252). The private link is the key; the database checks the rest. */
export async function handOverCompany(_: ClientState, f: FormData): Promise<ClientState> {
  const v = (k: string, n = 200) => String(f.get(k) ?? '').trim().slice(0, n), token = v('token', 40);
  if (!TOKEN.test(token)) return { ok: false, message: 'This page was not found. Open the newest link in your email.' };
  if (await busy('crew_lead', 20)) return { ok: false, message: SLOW };
  try { await server('crew_lead_add', { token, company: v('company', 120), contact: v('contact', 120), email: v('email'), phone: v('phone', 40), city: v('city', 80), note: v('note', 1001), agreed: f.get('agreed') === 'on' ? 'on' : '' }); }
  catch (e) { return { ok: false, message: said(e, 'That did not save. Try again in a moment.') }; }
  revalidatePath(`/refer/${token}`);
  return { ok: true, message: 'Thank you. We call them next, and your list shows where it stands.' };
}
