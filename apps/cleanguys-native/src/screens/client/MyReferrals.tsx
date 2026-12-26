import { Text, View } from 'react-native';
import { Card, H2, Note, P } from '@almash/kit/native-app/ui';
import { space, type, useTheme } from '@almash/kit/native-app/theme';
import { Screen } from '../../guide-scroll';
import { money } from '../../api';
import { Empty, LinkRow, Lined } from '../../ui/rows';
import { ShareLink } from '../../ui/share';
import { Facts, Loaded, cl, useLoad } from './parts';
import { shortDay } from '../../ui/month';
import { Title } from '../../ui/title';

const signed = (c: number) => (c < 0 ? `minus ${money(-c)}` : money(c));
/** A referral partner's own page (/refer/[token]), by the private link in the email: numbers, never who the client is. */
export function MyReferrals({ token }: { token: string }) {
  const s = useLoad(() => cl.partner(token), [token]); const { c } = useTheme();
  return (
    <Loaded s={s}>{(v) => (
      <Screen>
        <Title>{v.first_name ? `Thanks, ${v.first_name}` : 'Your referrals'}</Title>
        <P quiet>{`You earn ${v.rate_bp / 100}% of each new client's job before tax, once the job is done and paid.`}</P>
        {v.active ? <Card><H2>Your link and code</H2><ShareLink url={v.link} /><P>If a client calls us, they can give your code:</P><Text selectable style={{ fontSize: type.h2, fontWeight: '700', letterSpacing: 2, color: c.text }}>{v.code}</Text></Card>
          : <Note kind="warn">Your link is paused, so it brings no new clients. What you earned stays yours.</Note>}
        <Card>
          <Facts rows={[['Clients sent', String(v.leads)], ['Jobs paid', String(v.jobs)], ['Earned', signed(v.earned_cents)], ['Paid to you', money(v.sent_cents)]]} />
          <P quiet>{`${v.preparing_cents > 0 ? `${money(v.preparing_cents)} is on its way to you. ` : ''}${v.owed_cents > 0 ? `${money(v.owed_cents)} is waiting for the next payout. ` : ''}${v.owed_cents < 0 ? 'A client was refunded after we paid you. Your next commissions make it up. ' : ''}Payouts start at ${money(v.min_cents)}.`}</P>
        </Card>
        <View style={{ gap: space.s }}><H2>What you earned</H2>
          {v.lines.length ? <Card><Lined>{v.lines.map((e, i) => <LinkRow key={i} title={e.service} detail={`${shortDay(e.on)}${e.cents < 0 ? ', client refunded' : ''}`} trailing={signed(e.cents)} />)}</Lined></Card> : <Empty title="Nothing yet" body="The first job shows here when it is done and paid." />}</View>
        {v.payouts.length ? <View style={{ gap: space.s }}><H2>Payouts</H2><Card><Lined>{v.payouts.map((y, i) => <LinkRow key={i} title={`${y.sent ? 'Sent' : 'Planned for'} ${shortDay(y.on)}`} trailing={money(y.cents)} />)}</Lined></Card></View> : null}
      </Screen>
    )}</Loaded>
  );
}
