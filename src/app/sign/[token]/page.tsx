import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CONSENT_TEXT, signPage } from '@almash/kit/esign';
import { PageShell } from '@/components/page-shell';
import { SignDocumentPage } from '@/features/documents-to-sign/SignDocumentPage';
import { ClientForm } from '@/features/client/ClientForm';
import { field, labelCls } from '@/features/client/fields';
import { esignDb } from '@/integrations/esign';
import { pageMeta } from '@/lib/meta';
import { signAgreement } from '@/server/actions/client';
import { brandName, pageBrand, partnerHost, privateSeo } from '@/server/partner';

export const dynamic = 'force-dynamic';
// the link of a document staff sent to be signed (0179) is 64 hex characters; the link of an agreement never is
const DOCUMENT = /^[0-9a-f]{64}$/;
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const name = await brandName();
  if (DOCUMENT.test((await params).token)) return { ...pageMeta(await privateSeo(), { title: `Sign a document for ${name}`, description: `Read, fill in and sign a document ${name} sent you. This page is private to the link you were given.`, path: '/sign', noindex: true }), referrer: 'no-referrer' };
  return pageMeta(await privateSeo(), { title: `Sign your ${name} agreement`, description: `Read and sign your ${name} agreement online. This page is private to the link you were given.`, path: '/sign', noindex: true });
}

// The service agreement exactly as it will be signed: the text shown is the text whose fingerprint the signature
// carries (kit esign), so nobody signs anything other than what is on this screen.
export default async function SignPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ q?: string; back?: string }> }) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  if (DOCUMENT.test(token)) { if (await partnerHost()) notFound(); return <SignDocumentPage token={token} />; }
  const b = await pageBrand('sign', token);
  const f = await signPage(esignDb, token).catch(() => null);
  if (!f) notFound();
  const back = sp.q && /^[0-9a-f-]{36}$/.test(sp.q) ? sp.q : '';
  const [title, ...blocks] = f.blocks[0]?.t === 'title' ? f.blocks : [{ t: 'title' as const, text: f.agreement.title }, ...f.blocks];
  return (
    <PageShell title={title!.text} intro={`For ${f.signer_name}. Read it through, then sign below.`} trail={[[f.subject.startsWith('sub:') ? 'Subcontractor agreement' : 'Service agreement']]} path="/sign" seo={b.seo}>
      <article className="space-y-4 rounded-xl border border-border bg-card p-6 text-base text-foreground" data-testid="agreement">
        {blocks.map((b, i) => b.t === 'h' ? <h2 key={i} className="pt-2 font-heading text-xl font-bold">{b.text}</h2> : b.t === 'li' ? <p key={i} className="pl-4">&bull; {b.text}</p> : <p key={i}>{b.text}</p>)}
        <p className="text-sm text-muted-foreground">Version {f.agreement.version}</p>
      </article>
      <div className="mt-8">
        {f.status === 'signed' ? <p role="status" className="font-semibold text-emerald-800">This agreement is signed. {back ? <Link href={`/q/${back}`} className="underline">Back to your quote</Link> : null}</p>
          : f.status !== 'open' ? <p role="status" className="text-foreground">This signing link is no longer open. {back ? <Link href={`/q/${back}`} className="text-primary underline">Start again from your quote</Link> : 'Start again from your quote email.'}</p>
          : (
            <ClientForm action={signAgreement} label="Sign the agreement" hidden={{ link: token, q: back, content: f.content_sha256, back: sp.back === 'sub' ? 'sub' : '' }} testId="sign-form">
              <label className={labelCls}>Type your full name to sign<input name="signed_name" required autoComplete="name" placeholder={f.signer_name} className={field} /></label>
              <p className="text-sm text-muted-foreground">Type it as {f.signer_name}.</p>
              <label className="flex items-start gap-3 text-base text-foreground"><input type="checkbox" name="consent" className="mt-1 h-5 w-5" /><span>{CONSENT_TEXT}</span></label>
            </ClientForm>
          )}
      </div>
    </PageShell>
  );
}
