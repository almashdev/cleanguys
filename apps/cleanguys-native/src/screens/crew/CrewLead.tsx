import { useState } from 'react';
import { phoneText } from '../../ui/phone';
import { Badge, Button, Card, Field, H2, P, Row } from '@almash/kit/native-app/ui';
import { money, words } from '../../api';
import { longDay, priceText, when } from '../../api/crew';
import { Missing, PageList, Result, crewApi, useAct, useLoad, Waiting } from './parts';
import { Title } from '../../ui/title';

/** A request from the company's own site (/subcontractor/site/leads/[id]) and the quote it sends in the company's name. */
export function CrewLead({ id }: { id: string }) {
  const { data: l, err, offline, reload } = useLoad(() => crewApi.lead(id));
  const a = useAct();
  const [lines, setLines] = useState<Array<{ label: string; quantity: string; unit: string }> | null>(null); const [note, setNote] = useState('');
  if (!l) return <PageList items={[<Waiting key="w" err={err} offline={offline} retry={reload} />]} onRefresh={reload} />;
  const c = l.copy;
  const canQuote = !l.quote || !['sent', 'accepted'].includes(l.quote.status);
  const ls = lines ?? [0, 1, 2].map((i) => ({ label: i === 0 ? l.service : '', quantity: '1', unit: i === 0 && l.from_cents ? (l.from_cents / 100).toFixed(2) : '' }));
  const setL = (i: number, p: Partial<(typeof ls)[number]>) => setLines(ls.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const miss = [...(ls[0]!.label.trim() ? [] : ['line 1 work']), ...(priceText(ls[0]!.unit) ? [] : ['line 1 price'])];
  const badPrice = ls.some((x) => x.unit.trim() && !priceText(x.unit));
  const items = [
    <Title key="t">{`${l.service} for ${l.name}`}</Title>, <P key="s" quiet>{`Request ${l.number} · ${when(l.created_at)}`}</P>,
    <Card key="req"><H2>{c.requestTitle}</H2><Badge>{words(l.status)}</Badge>
      <P>Client: {l.name} · {l.email}{l.phone ? ` · ${phoneText(l.phone)}` : ''}</P><P>Property: {[l.address, l.city, l.postal].filter(Boolean).join(', ')}</P><P>Preferred date: {l.preferred_date ? longDay(l.preferred_date) : 'Any'}</P>
      {l.notes ? <P quiet>{l.notes}</P> : null}</Card>,
    ...(l.quote ? [<Card key="q"><H2>{`Quote ${l.quote.number}`}</H2><Badge>{words(l.quote.status)}</Badge>
      {l.quote.lines.map((x, i) => <Row key={i} title={x.label} trailing={money(x.total_cents)} />)}
      <P>Total with HST {money(l.quote.total_cents)}{l.quote.deposit_cents ? `, deposit ${money(l.quote.deposit_cents)}` : ''}</P></Card>] : []),
    ...(canQuote ? [<Card key="send"><H2>{c.quoteSendTitle}</H2><P quiet>{c.quoteHelp}</P>
      {ls.map((x, i) => <Card key={i}>
        <Field label={`Line ${i + 1} work`} value={x.label} onChangeText={(v) => setL(i, { label: v })} maxLength={120} />
        <Field label={`Line ${i + 1} quantity`} value={x.quantity} onChangeText={(v) => setL(i, { quantity: v })} inputMode="decimal" maxLength={10} />
        <Field label={`Line ${i + 1} price each ($)`} value={x.unit} onChangeText={(v) => setL(i, { unit: v })} inputMode="decimal" maxLength={12} /></Card>)}
      <Field label={c.note} value={note} onChangeText={setNote} multiline maxLength={1000} />
      <Missing list={miss} />{badPrice ? <P>Write each price as dollars, like 120.50.</P> : null}
      <Button title="Send the quote" disabled={miss.length > 0 || badPrice} busy={a.busy === 'send'}
        onPress={() => a.run('send', () => crewApi.sendQuote(id, ls.map((x) => ({ ...x, unit: priceText(x.unit) || x.unit })), note), reload)} />
      <Result ok={a.ok} bad={a.bad} /></Card>] : [])
  ];
  return <PageList items={items} onRefresh={reload} />;
}
