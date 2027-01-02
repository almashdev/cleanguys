import { useState } from 'react';
import { Button, Card, H1, H2, P, Reveal, Row } from '@almash/kit/native-app/ui';
import { money, words } from '../../api';
import { when } from '../../api/crew';
import { PageList, crewApi, useLoad, useSearch, Waiting } from './parts';
import { useGo } from '../../nav';
import { Title } from '../../ui/title';

/** Earnings (/subcontractor/earnings): what is on its way, what was sent, tips, and each finished job's payout. */
export function CrewEarnings() {
  const { data: d, err, offline, reload } = useLoad(() => crewApi.earnings());
  const go = useGo();
  const [only, setOnly] = useState<'all' | 'sent' | 'waiting'>('all');
  const s = useSearch(d?.rows ?? [], (r) => `${r.job_number} ${r.service}`);
  if (!d) return <PageList items={[<Waiting key="w" err={err} offline={offline} retry={reload} />]} onRefresh={reload} />;
  const c = d.copy;
  const rows = s.shown.filter((r) => only === 'all' || (only === 'sent' ? r.status === 'sent' : r.status !== 'sent'));
  const items = [
    <Title key="t">{c.title}</Title>, <P key="s" quiet>{c.sub}</P>,
    <Card key="w"><H1>{money(d.totals.waiting)}</H1><P quiet>{c.waiting}</P></Card>,
    <Card key="n"><H1>{money(d.totals.sent)}</H1><P quiet>{c.sent}</P></Card>,
    <Button key="st" kind="quiet" title={c.statements ?? 'Monthly statements'} onPress={() => go('CrewStatements')} />,
    <H2 key="th">{c.tipsTitle}</H2>,
    ...(d.tips.length ? d.tips.map((t, i) => <Reveal key={i} i={i}><Row title={`${t.job_number} · ${when(t.at)}`} detail={words(t.status)} trailing={money(t.cents)} /></Reveal>) : [<P key="te" quiet>{c.tipsEmpty}</P>]),
    <H2 key="ph">{c.payoutsTitle}</H2>,
    ...(rows.length ? rows.map((r, i) => (
      <Reveal key={r.job_number} i={i}><Row title={`${r.job_number} · ${r.service}`}
        detail={[r.done_at ? `done ${when(r.done_at)}` : '', r.minutes ? `${Math.floor(r.minutes / 60)} h ${r.minutes % 60} min` : '', words(r.status), r.status === 'approved' && r.eligible_at ? `goes ${when(r.eligible_at)}` : ''].filter(Boolean).join(' · ')} trailing={money(r.payout_cents)} /></Reveal>)) : [<P key="pe" quiet>{s.searching || only !== 'all' ? 'No payout matches.' : c.payoutsEmpty}</P>])
  ];
  return <PageList items={items} onRefresh={reload} header={s.bar} onSearch={s.show} actions={[{ id: 'waiting', label: 'On its way' }, { id: 'sent', label: 'Sent' }, { id: 'all', label: 'All' }]} onAction={(id) => setOnly(id as 'all' | 'sent' | 'waiting')} />;
}
