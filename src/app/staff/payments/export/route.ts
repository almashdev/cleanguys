import { isoDay } from '@almash/kit/time';
import { door, showable } from '@/lib/db';
import { csvRows } from '@/lib/csv';
import { staff } from '@/server/session';

// Every payment as a CSV for Finance (the same read as the Payments page; the database checks the role).
export const dynamic = 'force-dynamic';
interface Pay { reference: string; kind: string; method: string; status: string; amount_cents: number; refunded_cents: number; card: string | null; created_at: string }
export async function GET() {
  const s = await staff();
  if (!s) return new Response('Sign in to continue.', { status: 401 });
  try {
    const d = await door<{ payments: Pay[] }>(s, 'staff_read', 'payments', { limit: 5000 });
    const body = csvRows([['Date', 'Reference', 'Kind', 'Method', 'Status', 'Amount', 'Refunded', 'Card'],
      ...d.payments.map((p) => [isoDay(p.created_at), p.reference, p.kind, p.method, p.status, (p.amount_cents / 100).toFixed(2), (p.refunded_cents / 100).toFixed(2), p.card ?? ''])]);
    return new Response(body, { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="cleanguys-payments-${isoDay()}.csv"`, 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  } catch (e) { return new Response(showable(e), { status: 403 }); }
}
