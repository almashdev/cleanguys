import { useState } from 'react';
import { Linking, View } from 'react-native';
import { Button, Card, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { money } from '../../api';
import { dateTo, type Labels, type Paper } from '../../api/client';
import { matchLink } from '../../links';
import { useGo } from '../../nav';
import { openFile } from '../../open-file';
import { Empty, LinkRow } from '../../ui/rows';
import { links } from '../../slices/client-links';
import { ListScreen, Loaded, Msg, cl, toneOf, useAct, useLoad, type ListItem } from './parts';
import { Title } from '../../ui/title';

const KINDS: Array<{ id: Paper['kind']; label: string; one: string }> = [{ id: 'agreement', label: 'Agreements', one: 'Agreement' }, { id: 'quote', label: 'Quotes', one: 'Quote' }, { id: 'invoice', label: 'Invoices', one: 'Invoice' }, { id: 'receipt', label: 'Receipts', one: 'Receipt' }];
const statusOf = (p: Paper, l: Labels) => (p.kind === 'quote' ? l.quote[p.status] : p.kind === 'invoice' ? l.invoice[p.status] : p.status.charAt(0).toUpperCase() + p.status.slice(1)) ?? p.status;

function PaperCard({ p, labels }: { p: Paper; labels: Labels }) {
  const go = useGo(); const act = useAct(); const [bad, setBad] = useState<string | null>(null); const one = KINDS.find((k) => k.id === p.kind)!.one;
  // an agreement is a file already; a quote, an invoice or a receipt is made as a PDF when it is asked for
  const download = () => { setBad(null); return p.kind === 'agreement' ? act.run(() => cl.document(p.id), (d) => { Linking.openURL(d.url); }, () => '')
    : act.run(() => cl.paper(p.kind, p.id), async (d) => { setBad((await openFile({ type: 'application/pdf', name: d.filename, data: d.data })).error); }, () => ''); };
  const at = p.link ? matchLink(p.link, links) : null;
  return (
    <Card>
      <LinkRow title={`${one} ${p.number}`} detail={`${p.title}, ${dateTo(p.at)}`} trailing={p.amount_cents === null ? undefined : money(p.amount_cents)} status={statusOf(p, labels)} tone={toneOf(p.status)} onPress={at ? () => go(at.screen, at.params) : undefined} />
      <Button kind="quiet" title="Get the PDF" busy={act.busy} onPress={download} />
      <Msg m={bad ? { ok: false, text: bad } : act.msg} />
    </Card>
  );
}
/** Every signed agreement, quote, invoice and receipt, newest first, each with its PDF (the website's /account/documents). */
export function ClientDocuments() {
  const go = useGo(); const s = useLoad(cl.papers);
  return (
    <Loaded s={s}>{({ papers, labels }) => {
      const items: ListItem[] = papers.map((p) => ({ key: `${p.kind}${p.id}`, group: p.kind, text: `${p.kind} ${p.number} ${p.title}`, node: <PaperCard p={p} labels={labels} /> }));
      return <ListScreen items={items} groups={KINDS} onRefresh={s.load} header={<View style={{ gap: space.s }}><Title>Your documents</Title><P quiet>Agreements, quotes, invoices and receipts.</P></View>}
        empty={papers.length ? <Empty title="Nothing of this kind yet" /> : <View style={{ gap: space.m }}><Empty title="No documents yet" body="They show here after your first quote." /><Button title="Ask for a quote" onPress={() => go('ClientRequest')} /></View>} />;
    }}</Loaded>
  );
}
