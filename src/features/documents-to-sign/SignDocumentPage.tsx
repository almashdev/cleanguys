import { headers } from 'next/headers';
import Link from 'next/link';
import '@almash/kit/sign-docs/sign-docs.css';
import { CONSENT_TEXT } from '@almash/kit/esign';
import { signDay } from '@almash/kit/sign-docs';
import { SignDocument } from '@almash/kit/sign-docs/SignForm';
import { PageShell } from '@/components/page-shell';
import { signDocs } from '@/server/sign-docs';
import { SIGN_WORDS } from './words';

const Frame = ({ title, intro, children }: { title: string; intro: string; children?: React.ReactNode }) => <PageShell title={title} intro={intro} trail={[['Document to sign']]} path="/document">{children}</PageShell>;
const Help = () => <p className="text-lg">Reply to the email it came with, or write to us from the <Link href="/contact" className="text-primary underline">contact page</Link>, and we send you a new link.</p>;
/** A document to sign, by its private link (REQ-112): read it, fill in the marked places, sign. No account is needed. */
export async function SignDocumentPage({ token }: { token: string }) {
  const d = await signDocs.open(token, await headers());
  if (d === 'limited') return <Frame title="Wait a little" intro="This page was opened too many times in the last hour. Try again later." />;
  if (!d) return <Frame title="This link does not work" intro="It is not complete, or the document was withdrawn."><Help /></Frame>;
  if (d.status === 'expired') return <Frame title="This link has ended" intro="The time to sign is over."><Help /></Frame>;
  return (
    <Frame title={d.title} intro={`${d.number}, for ${d.name}.${d.status === 'open' ? ` Read it, fill in the marked places and sign by ${signDay(d.until, SIGN_WORDS.timeZone)}.` : ''}`}>
      <SignDocument token={token} doc={d} timeZone={SIGN_WORDS.timeZone} consent={CONSENT_TEXT} api="/api/document" />
    </Frame>
  );
}
