import 'server-only';
import { inboxAction, type HistoryRow } from '@almash/kit/inbox';
import { CATALOGUE } from '@/emails/templates';
import { door, Refusal } from '@/lib/db';
import { staffDb } from './chat';
import { investorDeps } from './investor';

/** In the history an email of ours has its subject instead of its code. */
const named = (d: unknown): unknown => {
  const h = d as { rows?: HistoryRow[] };
  return Array.isArray(h?.rows) ? { ...h, rows: h.rows.map((r) => (r.kind === 'update' && r.title && Object.hasOwn(CATALOGUE, r.title) ? { ...r, title: CATALOGUE[r.title as keyof typeof CATALOGUE].subject } : r)) } : d;
};
/** One request of the inbox (0233, kit inbox), for the website's page and the app's. The database decides what this person sees and may do. */
export async function inboxFor(me: { id: string; aal: string }, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const from = body.action === 'email' ? (await door<{ name: string }>(me, 'staff_read', 'whoami')).name : '';   // an email is signed with their name
  return inboxAction({
    by: me.id, chat: staffDb, refusal: (e) => (e instanceof Refusal ? e.message : null),
    read: async (p) => named(await door(me, 'staff_read', 'inbox', p)), act: (p) => door(me, 'staff_do', 'inbox_do', p),
    email: { brand: investorDeps().brand, from, send: (p) => door(me, 'staff_do', 'lead_email', p) }
  }, body);
}
