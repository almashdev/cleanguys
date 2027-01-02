import { useState } from 'react';
import { Linking } from 'react-native';
import { nextCard, progressWords, STATE_WORDS } from '@almash/kit/steps';
import { Card, H2, P, Button, Reveal } from '@almash/kit/native-app/ui';
import { money } from '../../api';
import { useGo } from '../../nav';
import { LinkRow } from '../../ui/rows';
import { directions, when, type Dashboard } from '../../api/crew';
import { JobCard } from './JobCard';
import { useOpenPath } from './links';
import { flushNow, useWaiting } from './offline';
import { crewApi, PageList, Result, useAct, useLoad, useSearch, Waiting } from './parts';
import { shortDay } from '../../ui/month';
import { Title } from '../../ui/title';

/** Home (/subcontractor): the next thing first. Setting up: the steps left. Active: open offers, today, coming up, notices. */
export function CrewHome() {
  const go = useGo(); const openPath = useOpenPath();
  const { data: d, err, offline, reload } = useLoad(() => crewApi.dashboard());
  const act = useAct(); const q = useWaiting(); const [all, setAll] = useState(false);
  const open = (id: string) => go('CrewJob', { id });
  const s = useSearch<Dashboard['today'][number]>([...(d?.today ?? []), ...(d?.upcoming ?? [])], (j) => `${j.job_number} ${j.service} ${j.city ?? ''}`);
  if (!d) return <PageList items={[<Waiting key="w" err={err} offline={offline} retry={reload} />]} onRefresh={reload} />;
  const c = d.copy; const st = d.company.status;
  const today = s.shown.filter((j) => d.today.some((t) => t.id === j.id)); const upcoming = s.shown.filter((j) => !d.today.some((t) => t.id === j.id));
  const route = d.today.map((j) => j.address).filter(Boolean);
  const step = d.track ? nextCard(d.track) : null;
  const items = [
    <Title key="t">{d.company.name}</Title>,
    ...(d.checks.length ? [<Card key="checks"><H2>{d.checks.some((i) => i.severity === 'blocking') ? 'Fix before going on: your company record' : 'Please check: your company record'}</H2>
      {d.checks.map((i) => <P key={i.key}>{i.severity === 'blocking' ? 'Must fix: ' : ''}{i.message} {i.fix}</P>)}<Button kind="quiet" title="Open Account to fix these details" onPress={() => go('CrewOnboarding')} /></Card>] : []),
    ...(q.waiting ? [<Card key="queue"><P>{q.waiting} {q.waiting === 1 ? 'change waits' : 'changes wait'} for a signal. They are sent by themselves.</P><Button kind="quiet" title="Send now" onPress={async () => { await flushNow(); await reload(); }} /></Card>] : []),
    ...(step ? [<Card key="step">
      <P quiet>{`${step.yours ? 'Your turn' : 'With CleanGuys'}, ${progressWords(d.track!)}`}</P><H2>{step.title}</H2>{step.why ? <P>{step.why}</P> : null}
      {step.left.map((x) => <P key={x}>{x}</P>)}
      <P quiet>{`Time: ${step.time}.${step.bring ? ` Have ready: ${step.bring}.` : ''}${step.after ? ` After this: ${step.after}.` : ''}`}</P>
      {step.href ? <Button title="Do it now" onPress={() => { openPath(step.href!); }} /> : null}
      <Button kind="quiet" title={all ? 'Hide the steps' : 'All steps'} onPress={() => setAll(!all)} />
      {all ? d.track!.stages.map((x) => <P key={x.code} quiet={x.state !== 'current'}>{`${x.label}: ${STATE_WORDS[x.state]}`}</P>) : null}
    </Card>] : []),
    ...(!step && st === 'onboarding' ? [<Card key="setup"><H2>{c.finishTitle ?? ''}</H2><P>{c.finish ?? ''}</P><Button title={c.finishButton ?? ''} onPress={() => go('CrewOnboarding')} /></Card>] : []),
    ...(!step && (st === 'applied' || st === 'pending') ? [<Card key="app"><H2>{c.applicationTitle ?? ''}</H2><P>{c.application ?? ''}</P></Card>] : []),
    ...(c.againTitle ? [<Card key="again"><H2>{c.againTitle}</H2><P>{c.again}</P><P quiet>{c.againStays}</P>
      <Button title={c.againButton ?? ''} busy={act.busy === 'again'} onPress={() => act.run('again', () => crewApi.startAgreement(), (r) => { if (!openPath(`/sign/${(r as { token: string }).token}`)) go('CrewOnboarding'); })} /></Card>] : []),
    ...(st === 'paused' ? [<Card key="paused"><H2>{c.pausedTitle ?? ''}</H2><P>{c.paused ?? ''}</P></Card>] : []),
    <H2 key="oh">{c.offersTitle ?? ''}</H2>,
    ...(d.offers.length ? d.offers.map((o, i) => <Reveal key={o.offer_id} i={i}><Card><LinkRow title={`${o.service} on ${shortDay(o.date)}`} detail={[o.area ?? o.city, `open until ${when(o.expires_at)}`].filter(Boolean).join(' · ')} trailing={money(o.offer_payout_cents)} status={o.mode === 'assigned' ? 'Offered to you' : 'First to accept'} tone="warn" onPress={() => open(o.id)} /></Card></Reveal>) : [<P key="oe" quiet>{c.offersEmpty}</P>]),
    <H2 key="th">{c.todayTitle ?? ''}</H2>,
    ...(route.length > 1 ? [<Button key="route" kind="quiet" title="Route for the day" onPress={() => Linking.openURL(directions(route))} />] : []),
    ...(today.length ? today.map((j, i) => <Reveal key={j.id} i={i}><JobCard j={j} open={open} /></Reveal>) : [<P key="te" quiet>{c.todayEmpty}</P>]),
    <H2 key="uh">{c.upcomingTitle ?? ''}</H2>,
    ...(upcoming.length ? upcoming.map((j, i) => <Reveal key={j.id} i={i}><JobCard j={j} open={open} /></Reveal>) : [<P key="ue" quiet>{c.upcomingEmpty}</P>]),
    <H2 key="nh">{c.noticesTitle ?? ''}</H2>,
    ...(d.unread ? [<Button key="mr" kind="quiet" title={c.markRead ?? ''} busy={act.busy === 'read'} onPress={() => act.run('read', () => crewApi.readNotices(), reload)} />] : []),
    ...(d.notices.length ? d.notices.map((n) => <LinkRow key={n.id} icon="bell" title={n.title} detail={when(n.at)} trailing={n.read ? '' : 'New'} onPress={() => { const p = n.url.startsWith('/') ? n.url : ''; if (p) openPath(p); }} />) : [<P key="ne" quiet>{c.noticesEmpty}</P>]),
    <Result key="r" ok={act.ok} bad={act.bad} />
  ];
  return <PageList items={items} onRefresh={reload} header={s.bar} onSearch={s.show} actions={[{ id: 'calendar', label: 'Calendar' }, { id: 'earnings', label: 'Earnings' }, { id: 'account', label: 'Account' }]}
    onAction={(id) => go(id === 'calendar' ? 'CrewCalendar' : id === 'earnings' ? 'CrewEarnings' : 'CrewOnboarding')} />;
}
