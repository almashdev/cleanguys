'use server';
import { amountText } from '@almash/kit/native-app/typing';
import { revalidatePath } from 'next/cache';
import { ADMIN_COPY } from '@/features/admin/copy';
import { adminFleetFee, adminInvoiceStatus, adminJobMessage, adminJobSave, adminServiceSave } from '@/features/admin/legacy';
import type { DoorUser } from '@/lib/db';
import { staff } from '@/server/session';

// The forms of the older Admin pages (/admin, jobs, invoices, crews, services). The database checks the Admin and the rule.
interface State { ok: boolean; message: string }
const v = (f: FormData, k: string, n = 300) => String(f.get(k) ?? '').trim().slice(0, n);
const no = (message: string): State => ({ ok: false, message });
async function save(paths: string[], done: string, write: (me: DoorUser) => Promise<string | null>): Promise<State> {
  const me = await staff();
  if (!me) return no('Your session has ended. Sign in again.');
  const why = await write(me);
  if (why) return no(why);
  for (const p of paths) revalidatePath(p);
  return { ok: true, message: done };
}
export async function saveDeskJob(_: State, f: FormData) {
  const id = v(f, 'id', 40);
  return save([`/admin/jobs/${id}`, '/admin/jobs', '/admin'], ADMIN_COPY.job.saved, (me) => adminJobSave(me, id, { status: v(f, 'status', 20), fleet_id: v(f, 'fleet_id', 40), internal_notes: v(f, 'internal_notes', 4000) }));
}
export async function sendDeskMessage(_: State, f: FormData) {
  const id = v(f, 'id', 40);
  return save([`/admin/jobs/${id}`], ADMIN_COPY.job.sent, (me) => adminJobMessage(me, id, v(f, 'message', 2000)));
}
export async function cancelDeskInvoice(_: State, f: FormData) { return save(['/admin/invoices'], ADMIN_COPY.invoices.cancelled, (me) => adminInvoiceStatus(me, v(f, 'id', 40), 'void')); }
export async function saveDeskFee(_: State, f: FormData) { return save(['/admin/fleets'], 'Saved.', (me) => adminFleetFee(me, v(f, 'id', 40), v(f, 'fee_pct', 6))); }
export async function saveDeskService(_: State, f: FormData) {
  const raw = amountText(v(f, 'price', 12));
  if (raw && !/^\d{1,6}(\.\d{1,2})?$/.test(raw)) return no('Write the price in dollars, like 150.');
  return save(['/admin/services', '/services', `/services/${v(f, 'slug', 60)}`, '/'], ADMIN_COPY.services.saved, (me) => adminServiceSave(me, v(f, 'slug', 60), { price: Number(raw) || null, unit: v(f, 'unit', 40), active: f.get('active') === 'on' }));
}
