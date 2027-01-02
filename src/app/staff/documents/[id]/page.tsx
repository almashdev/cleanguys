import Link from 'next/link';
import { notFound } from 'next/navigation';
import '@almash/kit/sign-docs/sign-docs.css';
import type { DocView } from '@almash/kit/sign-docs';
import { SignDoc } from '@almash/kit/sign-docs/Staff';
import { SIGN_WORDS } from '@/features/documents-to-sign/words';
import { PageTitle } from '@/features/staff/ui';
import { door, Refusal } from '@/lib/db';
import { requireStaff } from '@/server/session';

export default async function Document({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireStaff(`/staff/documents/${id}`);
  const d = await door<DocView>(me, 'staff_read', 'sign_doc', { id }).catch((e: unknown) => { if (e instanceof Refusal && e.code === 'P0001') return null; throw e; });
  if (!d) notFound();
  return (<>
    <p className="crumbs mb-2 text-sm"><Link className="text-teal-800 underline" href="/staff/documents">Documents to sign</Link></p>
    <PageTitle title={d.title} sub={`${d.number}${d.by ? `, made by ${d.by}` : ''}`} />
    <SignDoc doc={d} words={SIGN_WORDS} />
  </>);
}
