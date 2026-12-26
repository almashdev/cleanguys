import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { SignDocumentPage } from '@/features/documents-to-sign/SignDocumentPage';
import { pageMeta } from '@/lib/meta';
import { brandName, privateSeo } from '@/server/partner';

// /sign is the address of agreements and opens in the app, so a document staff sent to be signed (0178) has its own address.
export const dynamic = 'force-dynamic';
export async function generateMetadata(): Promise<Metadata> {
  const name = await brandName();
  return { ...pageMeta(await privateSeo(), { title: `Sign a document for ${name}`, description: `Read, fill in and sign a document ${name} sent you. This page is private to the link you were given.`, path: '/document', noindex: true }), referrer: 'no-referrer' };
}
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{64}$/.test(token)) notFound();
  return <SignDocumentPage token={token} />;
}
