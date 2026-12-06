import { door, showable } from '@/lib/db';
import { staff } from '@/server/session';
import { VIEWS, isDay, isView, ledgerCsv, ledgerTables } from '@/features/staff/ledger';

// A view of the books for the accountant, as CSV or PDF: the same read and tables as the Accounting page. The database
// checks the role (Finance or Admin); nothing is cached. The CSV and PDF come from the @almash/ledger package.
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const s = await staff();
  if (!s) return new Response('Sign in to continue.', { status: 401 });
  const u = new URL(req.url).searchParams;
  const view = u.get('view') ?? '';
  if (!isView(view)) return new Response('Choose a view.', { status: 404 });
  const p = { view, ...(isDay(u.get('from') ?? '') ? { from: u.get('from') } : {}), ...(isDay(u.get('to') ?? '') ? { to: u.get('to') } : {}), ...(/^\d{4}$/.test(u.get('account') ?? '') ? { account: u.get('account') } : {}) };
  try {
    const d = await door<Record<string, unknown>>(s, 'staff_read', 'accounting', p);
    const name = `cleanguys-${VIEWS[view].toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${String(d.from)}-to-${String(d.to)}`;
    const head = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex' };
    if (u.get('format') === 'pdf') {
      const { ledgerPdf } = await import('@almash/kit/ledger/pdf');
      const body = await ledgerPdf(`CleanGuys: ${VIEWS[view]}`, `${view === 'tb' || view === 'bs' ? `As of ${String(d.to)}` : `${String(d.from)} to ${String(d.to)}`}, in CAD`, ledgerTables(d));
      return new Response(Buffer.from(body), { headers: { ...head, 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${name}.pdf"` } });
    }
    return new Response(ledgerCsv(ledgerTables(d, true)), { headers: { ...head, 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="${name}.csv"` } });
  } catch (e) { return new Response(showable(e), { status: 403 }); }
}
