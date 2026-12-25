import type { Metadata } from 'next';
import Link from 'next/link';
import { card, INVOICE_STATUS, QUOTE_STATUS } from '@/features/client/labels';
import { dateTo } from '@/lib/clock';
import { server } from '@/lib/db';
import { dollars } from '@/lib/money';
import { clientEmail } from '@/server/client';

export const metadata: Metadata = { title: 'Your documents', robots: { index: false } };
interface Paper { kind: 'agreement' | 'quote' | 'invoice' | 'receipt'; id: string; title: string; number: string; amount_cents: number | null; status: string; at: string; link: string | null }
const KINDS: Array<[Paper['kind'] | '', string]> = [['', 'All'], ['agreement', 'Agreements'], ['quote', 'Quotes'], ['invoice', 'Invoices'], ['receipt', 'Receipts']];
const ONE: Record<Paper['kind'], string> = { agreement: 'Agreement', quote: 'Quote', invoice: 'Invoice', receipt: 'Receipt' };
const status = (p: Paper) => (p.kind === 'quote' ? QUOTE_STATUS[p.status] : p.kind === 'invoice' ? INVOICE_STATUS[p.status] : p.status.charAt(0).toUpperCase() + p.status.slice(1)) ?? p.status;

// Every signed agreement, quote, invoice and receipt of this client, newest first, each with a PDF.
export default async function Documents({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const email = (await clientEmail())!;
  const [all, { kind = '' }] = await Promise.all([server<Paper[]>('client_papers', { email }), searchParams]);
  const rows = all.filter((p) => !kind || p.kind === kind);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Your documents</h1>
      <nav aria-label="Kind of document" className="flex flex-wrap gap-2">{KINDS.map(([k, t]) => <Link key={k} href={k ? `/account/documents?kind=${k}` : '/account/documents'} aria-current={kind === k ? 'page' : undefined}
        className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm font-semibold ${kind === k ? 'bg-primary text-primary-foreground' : 'border border-border bg-background text-foreground'}`}>{t}</Link>)}</nav>
      {rows.length ? <ul className="space-y-2" data-testid="papers">{rows.map((p) => (
        <li key={`${p.kind}${p.id}`} className={`${card} flex flex-wrap items-center justify-between gap-x-4 gap-y-1`}>
          <div className="min-w-0"><p className="break-words font-medium">{ONE[p.kind]} {p.number}</p><p className="text-sm text-muted-foreground">{p.title} · {dateTo(p.at)}{p.amount_cents !== null ? ` · ${dollars(p.amount_cents)}` : ''} · {status(p)}</p></div>
          <div className="flex gap-4 text-sm font-semibold">{p.link ? <Link href={p.link} className="inline-flex min-h-11 items-center text-primary underline">Open</Link> : null}
            <a href={p.kind === 'agreement' ? `/account/documents/${p.id}` : `/account/papers/${p.kind}/${p.id}`} className="inline-flex min-h-11 items-center text-primary underline" aria-label={`Download ${ONE[p.kind].toLowerCase()} ${p.number}`}>Download</a></div>
        </li>))}</ul>
        : <p className="text-sm">{all.length ? 'Nothing of this kind yet.' : <>No documents yet. They show here after your first quote. <Link href="/account/request" className="text-primary underline">Ask for a quote</Link></>}</p>}
    </div>
  );
}
