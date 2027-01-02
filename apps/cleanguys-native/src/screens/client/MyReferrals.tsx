import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, Field, H2, Note, P } from '@almash/kit/native-app/ui';
import { space, type, useTheme } from '@almash/kit/native-app/theme';
import { Screen } from '../../guide-scroll';
import { money } from '../../api';
import { Empty, LinkRow, Lined } from '../../ui/rows';
import { ShareLink } from '../../ui/share';
import { FINDER_STATUS } from '../../api/crew-leads';
import type { PartnerView } from '../../api/client';
import { Check, Facts, Loaded, Msg, cl, useAct, useLoad } from './parts';
import { shortDay } from '../../ui/month';
import { Title } from '../../ui/title';

const signed = (c: number) => (c < 0 ? `minus ${money(-c)}` : money(c));
const NONE = { company: '', contact: '', phone: '', email: '', city: '', note: '', agreed: false };
/** The crew company finder's part: hand over a company, and where each one stands (0252). */
function Finder({ v, token, reload }: { v: NonNullable<PartnerView['finder']>; token: string; reload: () => unknown }) {
  const act = useAct(); const [f, setF] = useState(NONE); const set = (k: Exclude<keyof typeof NONE, 'agreed'>) => (x: string) => setF((o) => ({ ...o, [k]: x }));
  const need = [...(f.company.trim() ? [] : ['the company name']), ...(f.contact.trim() ? [] : ['the person we talk to']), ...(f.phone.trim() || f.email.trim() ? [] : ['their phone or email'])];
  const send = () => need.length ? act.say(`Add ${need.join(' and ')}.`) : !f.agreed ? act.say('Ask them first, then tick that they agreed.') : act.run(() => cl.partnerCompany(token, f), () => { setF(NONE); void reload(); });
  return (
    <>
      <Card><H2>Hand over a company</H2>
        {v.open ? <>
          <P quiet>Talk to them first. We call only companies that agreed.</P>
          <Field label="Company name" value={f.company} onChangeText={set('company')} maxLength={120} autoComplete="off" />
          <Field label="Person we talk to" value={f.contact} onChangeText={set('contact')} maxLength={120} autoComplete="off" />
          <Field label="Their phone" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" maxLength={40} autoComplete="off" />
          <Field label="Their email" value={f.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="off" maxLength={200} />
          <Field label="City (optional)" value={f.city} onChangeText={set('city')} maxLength={80} autoComplete="off" />
          <Field label="What do they do? (optional)" value={f.note} onChangeText={set('note')} multiline maxLength={1000} />
          <Check on={f.agreed} onChange={(x) => setF((o) => ({ ...o, agreed: x }))}>They agreed that CleanGuys calls or emails them about work.</Check>
          <Button title="Hand it over" busy={act.busy} onPress={send} /></> : <P>We take no new companies right now. What you earned stays yours.</P>}
        <Msg m={act.msg} />
      </Card>
      <View style={{ gap: space.s }}><H2>Your companies</H2>
        {v.rows.length ? <Card><Lined>{v.rows.map((r, i) => <LinkRow key={i} title={r.company} detail={`${shortDay(r.on)}. ${FINDER_STATUS[r.status] ?? r.status}`} trailing={r.status === 'closed' ? undefined : `${money(r.fee_cents)}${r.status === 'active' ? '' : ' when active'}`} />)}</Lined></Card> : <Empty title="No company yet" body="The first one shows here when you hand it over." />}</View>
    </>
  );
}
/** A referral partner's own page (/refer/[token]), by the private link in the email: numbers, never who the client is. */
export function MyReferrals({ token }: { token: string }) {
  const s = useLoad(() => cl.partner(token), [token]); const { c } = useTheme();
  return (
    <Loaded s={s}>{(v) => (
      <Screen>
        <Title>{v.first_name ? `Thanks, ${v.first_name}` : 'Your referrals'}</Title>
        <P quiet>{v.finder ? v.finder.fee_cents > 0 ? `You earn ${money(v.finder.fee_cents)} for each crew company that becomes active with us.` : 'The crew companies you handed over, and what you earned.' : `You earn ${v.rate_bp / 100}% of each new client's job before tax, once the job is done and paid.`}</P>
        {v.finder ? <Finder v={v.finder} token={token} reload={s.load} /> : v.active ? <Card><H2>Your link and code</H2><ShareLink url={v.link} /><P>If a client calls us, they can give your code:</P><Text selectable style={{ fontSize: type.h2, fontWeight: '700', letterSpacing: 2, color: c.text }}>{v.code}</Text></Card>
          : <Note kind="warn">Your link is paused, so it brings no new clients. What you earned stays yours.</Note>}
        <Card>
          <Facts rows={[...(v.finder ? [['Companies', String(v.companies ?? 0)], ['Active', String(v.companies_active ?? 0)]] as Array<[string, string]> : [['Clients sent', String(v.leads)], ['Jobs paid', String(v.jobs)]] as Array<[string, string]>), ['Earned', signed(v.earned_cents)], ['Paid to you', money(v.sent_cents)]]} />
          <P quiet>{`${v.preparing_cents > 0 ? `${money(v.preparing_cents)} is ${v.finder ? 'being prepared for' : 'on its way to'} you. ` : ''}${v.owed_cents > 0 ? `${money(v.owed_cents)} is waiting for the next payout. ` : ''}${v.owed_cents < 0 ? 'A client was refunded after we paid you. Your next commissions make it up. ' : ''}Payouts start at ${money(v.min_cents)}.`}</P>
        </Card>
        <View style={{ gap: space.s }}><H2>What you earned</H2>
          {v.lines.length ? <Card><Lined>{v.lines.map((e, i) => <LinkRow key={i} title={e.service} detail={`${shortDay(e.on)}${e.cents < 0 ? ', client refunded' : ''}`} trailing={signed(e.cents)} />)}</Lined></Card> : <Empty title="Nothing yet" body={v.finder ? 'A company shows here when it becomes active.' : 'The first job shows here when it is done and paid.'} />}</View>
        {v.payouts.length ? <View style={{ gap: space.s }}><H2>Payouts</H2><Card><Lined>{v.payouts.map((y, i) => <LinkRow key={i} title={`${y.sent ? 'Sent' : 'Planned for'} ${shortDay(y.on)}`} trailing={money(y.cents)} />)}</Lined></Card></View> : null}
      </Screen>
    )}</Loaded>
  );
}
