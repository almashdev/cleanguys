import { Linking, Text, View } from 'react-native';
import { Button, Card, H2, P } from '@almash/kit/native-app/ui';
import { space, type, useTheme } from '@almash/kit/native-app/theme';
import { dateTo, homeParts, jobStep, longDay, nextVisit } from '../../api/client';
import { money } from '../../api';
import { nextLine, tierLine } from '../../api/rewards';
import { useGo } from '../../nav';
import { Empty, LinkRow } from '../../ui/rows';
import { ShareLink } from '../../ui/share';
import { OwedCard } from './OwedCard';
import { ListScreen, Loaded, Msg, Steps, SummaryCard, cl, toneOf, useAct, useLoad, type ListItem } from './parts';
import { GuideTarget } from '../../guide-target';
import { torontoToday, shortDay } from '../../ui/month';
import { Title } from '../../ui/title';

const GROUPS = [{ id: 'refer', label: 'Send a friend' }, { id: 'pay', label: 'To pay' }, { id: 'quotes', label: 'Quotes' }, { id: 'jobs', label: 'Your jobs' }, { id: 'rewards', label: 'Rewards' }, { id: 'repeat', label: 'Repeat visits' }, { id: 'docs', label: 'Documents' }, { id: 'updates', label: 'Updates' }];

/** The account home, as the website's dashboard: what to pay, quotes, jobs, repeat visits, documents and updates. */
export function ClientHome() {
  const go = useGo(); const s = useLoad(cl.account); const friend = useLoad(cl.refer); const shop = useLoad(cl.gifts); const act = useAct(); const { c } = useTheme();
  return (
    <Loaded s={s}>{(a) => {
      const { owed, total, quotes, jobs } = homeParts(a);
      const first = (a.customer?.name ?? '').split(' ')[0];
      const L = a.labels; const visit = nextVisit(a, torontoToday());
      const head = (id: string, title: string): ListItem => ({ key: `h-${id}`, group: id, text: title, heading: true, node: <H2>{title}</H2> });
      const none = (id: string, node: React.ReactNode): ListItem => ({ key: `n-${id}`, group: id, text: '', heading: true, node });
      const items: ListItem[] = [];
      if (owed.length) items.push(head('pay', owed.length > 1 ? `Still to pay: ${money(total)}` : 'Still to pay'), ...owed.map((r) => ({ key: `i-${r.key}`, group: 'pay', text: `${r.title} ${r.note ?? ''}`, node: <OwedCard r={r} /> })));
      items.push(head('quotes', 'Quotes'));
      quotes.forEach((q) => items.push({ key: `q-${q.number}`, group: 'quotes', text: `${q.service} quote ${q.number}`, node: <SummaryCard title={q.service} detail={`Quote ${q.number}${q.expires_at ? `, open until ${dateTo(q.expires_at)}` : ''}`} right={money(q.total_cents)} status={L.quote[q.status] ?? q.status} tone={toneOf(q.status)} onPress={() => go('ClientQuote', { token: q.token })} /> }));
      a.requests.forEach((r) => items.push({ key: `r-${r.number}`, group: 'quotes', text: `${r.service} request ${r.number}`, node: <SummaryCard title={r.service} detail={`Request ${r.number}, we are preparing your quote`} /> }));
      if (!quotes.length && !a.requests.length) items.push(none('quotes', <View style={{ gap: space.s }}><P>No open quote.</P><GuideTarget name="client-ask-quote" page="/account"><Button kind="quiet" title="Ask for a quote" onPress={() => go('ClientRequest')} /></GuideTarget></View>));
      items.push(head('jobs', 'Your jobs'));
      jobs.forEach((j, n) => items.push({ key: `j-${j.id}`, group: 'jobs', text: `${j.service} job ${j.job_number}`, node: <GuideTarget name={n === 0 ? 'client-job-open' : `client-job-${n}`} page="/account"><SummaryCard title={j.service} detail={`Job ${j.job_number}, ${j.date ? shortDay(j.date) : j.preferred_date ? `asked for ${shortDay(j.preferred_date)}` : 'date to be confirmed'}`} status={L.job[j.status] ?? j.status} tone={toneOf(j.status)} onPress={() => go('ClientJob', { id: j.id })} /></GuideTarget> }));
      if (!jobs.length) items.push(none('jobs', <View style={{ gap: space.s }}><P>No job booked right now. Past jobs are in History.</P></View>));
      const r = a.rewards;
      if (r) items.push(head('rewards', 'Rewards'), { key: 'rewards', group: 'rewards', text: `rewards ${r.tier}`, node: (
        <View style={{ gap: space.s }}>
          <SummaryCard title={tierLine(r)} detail={nextLine(r) ?? ''} />
          {r.codes.map((x) => <SummaryCard key={x.code} title={`${x.label}: ${x.code}`} detail={`One use, until ${shortDay(x.ends_on)}`} />)}
          {r.birthday_percent && !a.customer?.birthday ? <Button kind="quiet" title={`Add your birthday for ${r.birthday_percent}% off`} onPress={() => go('AccountSettings')} /> : null}
        </View>
      ) });
      if (a.series?.length) {
        items.push(head('repeat', 'Repeat visits'));
        a.series.forEach((r) => items.push({ key: `s-${r.id}`, group: 'repeat', text: `${r.service} repeat`, node: (
          <View style={{ gap: space.s }}>
            <SummaryCard title={r.service} detail={`Every ${r.every_weeks === 1 ? 'week' : `${r.every_weeks} weeks`}, ${money(r.total_cents)} a visit with HST. ${r.status === 'active' ? `Next visit ${shortDay(r.next_on)}.` : 'Paused.'}${r.until_on ? ` Until ${shortDay(r.until_on)}.` : ''}`} />
            {r.billing?.status === 'active' ? <P quiet>{`${r.billing.bill === 'month' ? `One invoice a month${r.billing.next_on ? `, next ${longDay(r.billing.next_on)}` : ''}.` : 'An invoice comes after each visit.'}${r.billing.card ? ` Your ${r.billing.card.brand ?? 'card'} ending ${r.billing.card.last4 ?? ''} pays it on the due day.` : ''}`}</P> : null}
            {r.billing?.card ? <Button kind="quiet" busy={act.busy} title="Take my card off" onPress={() => act.run(() => cl.cardOff(r.billing!.card!.id), s.load)} /> : null}
            <Button kind="quiet" busy={act.busy} title={r.status === 'active' ? 'Pause the visits' : 'Start the visits again'} onPress={() => act.run(() => cl.repeat(r.id, r.status === 'active' ? 'paused' : 'active'), s.load)} />
            <Button kind="quiet" busy={act.busy} title="Stop the visits" onPress={() => act.run(() => cl.repeat(r.id, 'ended'), s.load)} />
          </View>
        ) }));
      }
      const f = friend.data;
      if (f && (f.on || f.codes.length)) items.push(head('refer', 'Send a friend'), { key: 'refer', group: 'refer', text: 'send a friend referral link', node: (
        <Card>
          {f.on ? <><P>{`Your friend gets ${f.percent}% off their first job. You get ${money(f.amount_cents)} off your next one when that job is paid, up to ${f.year_max} friends a year.`}</P><ShareLink url={f.url} text={`Here is ${f.percent}% off your first job with CleanGuys.`} /></> : null}
          {f.waiting || f.earned ? <P quiet>{`${f.waiting ? `${f.waiting} ${f.waiting === 1 ? 'friend has' : 'friends have'} asked for a quote. ` : ''}${f.earned ? `${f.earned} earned this year.` : ''}`.trim()}</P> : null}
          {f.codes.map((x) => <P key={x.code}>{`${x.label}: ${x.code}, one use, until ${longDay(x.ends_on)}`}</P>)}
        </Card>
      ) });
      if (shop.data?.shown) items.push({ key: 'gifts', group: 'refer', text: 'gift cards', node: <SummaryCard title="Gift cards" detail="Give one, or check what is left on yours" onPress={() => go('GiftCards')} /> });
      if (a.documents.length) {
        items.push(head('docs', 'Documents'));
        a.documents.forEach((d) => items.push({ key: `d-${d.id}`, group: 'docs', text: `agreement ${d.subject}`, node: <SummaryCard title={`Signed service agreement, ${d.subject.replace('quote:', 'quote ')}`} detail={dateTo(d.created_at)} onPress={() => act.run(() => cl.document(d.id), (x) => { Linking.openURL(x.url); }, () => '')} /> }));
      }
      items.push({ key: 'all-docs', group: 'docs', text: 'all documents and receipts', node: <SummaryCard title="All documents and receipts" detail="Agreements, quotes, invoices and receipts, each as a PDF" onPress={() => go('ClientDocuments')} /> });
      if (a.updates.length) {
        items.push(head('updates', 'Updates'));
        a.updates.slice(0, 5).forEach((u, n) => items.push({ key: `u-${n}`, group: 'updates', text: u.label, node: <LinkRow icon="bell" title={u.label} detail={[dateTo(u.at), u.number].filter(Boolean).join(', ')} /> }));
      }
      return (
        <ListScreen items={items} groups={GROUPS} onRefresh={() => Promise.all([s.load(), friend.load(), shop.load()])} onNew={() => go('ClientRequest')} newLabel="Quote"
          header={<View style={{ gap: space.s }}><Title>{first ? `Hi ${first}` : 'Your account'}</Title><Msg m={act.msg} />
            {visit ? <Card onPress={() => go('ClientJob', { id: visit.id })}>
              <Text style={{ fontSize: type.small, fontWeight: '700', color: c.ink }}>{visit.status === 'en_route' ? 'Your crew is on the way' : visit.status === 'in_progress' ? 'Your crew is working now' : 'Your next visit'}</Text>
              <Text style={{ fontSize: type.h2, fontWeight: '700', color: c.text }}>{visit.date ? longDay(visit.date) : ''}</Text>
              <Text style={{ fontSize: type.body, color: c.text2 }}>{`${visit.service}, job ${visit.job_number}`}</Text>
              {jobStep(visit.status, L.steps) >= 0 ? <Steps steps={L.steps} at={jobStep(visit.status, L.steps)} names={L.job} /> : null}
            </Card> : null}
            {owed.length ? <P>{`Still to pay: ${money(total)}. See Still to pay below.`}</P> : null}
          </View>}
          empty={<Empty title="Nothing here" />} />
      );
    }}</Loaded>
  );
}
