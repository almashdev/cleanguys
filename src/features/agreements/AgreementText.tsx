import type { Block } from '@almash/kit/esign';

/** An agreement as people read it: on the page where they sign it and in the Admin's preview. */
export function AgreementText({ blocks }: { blocks: readonly Block[] }) {
  return <>{blocks.map((b, i) => b.t === 'h' ? <h2 key={i} className="pt-2 font-heading text-xl font-bold">{b.text}</h2> : b.t === 'li' ? <p key={i} className="pl-4">&bull; {b.text}</p> : b.t === 'title' ? <p key={i} className="font-heading text-2xl font-bold">{b.text}</p> : <p key={i}>{b.text}</p>)}</>;
}
