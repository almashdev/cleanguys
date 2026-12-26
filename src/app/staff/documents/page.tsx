import Link from 'next/link';
import '@almash/kit/sign-docs/sign-docs.css';
import type { DocRow } from '@almash/kit/sign-docs';
import { SignDocsList } from '@almash/kit/sign-docs/SignDocsList';
import { SignDocUpload } from '@almash/kit/sign-docs/Staff';
import { SIGN_WORDS } from '@/features/documents-to-sign/words';
import { COPY } from '@/features/staff-ops/copy';
import { Card, Empty, PageTitle } from '@/features/staff/ui';
import { door } from '@/lib/db';
import { requireStaff } from '@/server/session';

// Documents to sign (REQ-112): upload any PDF, check the places the tool found, send it, and follow it until it is signed.
export default async function Documents({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const me = await requireStaff('/staff/documents');
  const q = ((await searchParams).q ?? '').slice(0, 60), rows = await door<DocRow[]>(me, 'staff_read', 'sign_docs', { q });
  return (<>
    <PageTitle title={COPY.documents.title} sub={COPY.documents.sub} />
    <Card title="New document"><SignDocUpload words={SIGN_WORDS} /></Card>
    <form method="get" action="/staff/documents" className="my-4 flex flex-wrap items-end gap-2"><label className="text-sm font-semibold">Search<input type="search" name="q" defaultValue={q} maxLength={60} placeholder="Title, number, name or email" className="mt-1 block min-h-11 rounded-md border border-slate-300 bg-white px-3 text-sm font-normal" /></label>
      <button className="min-h-11 rounded-md border border-slate-300 bg-white px-4 text-sm font-semibold">Show</button>{q ? <Link href="/staff/documents" className="inline-flex min-h-11 items-center text-sm underline">Clear</Link> : null}</form>
    {q && !rows.length ? <Empty>No document fits that search.</Empty> : <SignDocsList rows={rows} words={SIGN_WORDS} />}
  </>);
}
