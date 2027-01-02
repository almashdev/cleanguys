import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, Field, H2, P } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import { addressLine, dateTo, isDay, longDay, toPay, type QuoteView } from '../../api/client';
import { money } from '../../api';
import { useGo } from '../../nav';
import { DateField } from '../../ui/fields';
import { GiftUse } from './GiftUse';
import { Check, Facts, Loaded, Msg, Section, cl, useAct, useLoad } from './parts';
import { shortDay } from '../../ui/month';
import { Title } from '../../ui/title';

function Pills({ names, step }: { names: string[]; step: number }) {
  const { c } = useTheme();
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{names.map((t, i) => <View key={t} style={{ paddingHorizontal: space.m, paddingVertical: 6, borderRadius: 999, backgroundColor: step > i + 1 ? c.surface : step === i + 1 ? c.ink : c.surface }}><Text style={{ fontSize: type.small, fontWeight: '600', color: step === i + 1 ? c.onInk : step > i + 1 ? c.ok : c.text }}>{i + 1}. {t}</Text></View>)}</View>;
}

function Booking({ q, token, reload }: { q: QuoteView; token: string; reload: () => Promise<void> }) {
  const go = useGo(); const act = useAct(); const code = useAct(); const no = useAct();
  const [date, setDate] = useState(q.chosen_date ?? (q.preferred_date && q.preferred_date >= q.min_date ? q.preferred_date : '')); const [terms, setTerms] = useState(false);
  const [promo, setPromo] = useState(''); const [open, setOpen] = useState<'' | 'code' | 'decline'>(''); const [why, setWhy] = useState('');
  const step = q.signed_at ? 3 : 1; const part = q.deposit_cents - toPay(q); const other = part - (q.gift_cents ?? 0);
  return (
    <Card>
      <H2>{`Book it in ${q.deposit_cents ? 'three' : 'two'} steps`}</H2>
      <Pills names={['Pick your date', 'Sign the agreement', ...(q.deposit_cents ? ['Pay the deposit'] : [])]} step={step} />
      {q.signed_at ? <Msg m={{ ok: true, text: 'Thank you, the agreement is signed.' }} /> : null}
      {!q.signed_at ? (
        <>
          <DateField label="The date you would like us to come" value={date} onChange={setDate} min={q.min_date} />
          <P quiet>We confirm the crew and the arrival window by email. Weather can move a date; we then offer the next available day at the same price.</P>
          <Check on={terms} onChange={setTerms}>{`I accept the service terms, including the cancellation terms: free up to ${q.cancel.free_hours} hours before, ${q.cancel.mid_pct}% of the total kept from the deposit between ${q.cancel.free_hours} and ${q.cancel.late_hours} hours, ${q.cancel.late_pct}% under ${q.cancel.late_hours} hours.`}</Check>
          <Msg m={act.msg} />
          <Button title="Continue to the agreement" busy={act.busy} onPress={() => isDay(date) ? act.run(() => cl.quoteAccept(token, date, terms), (d) => go('ClientSign', { token: d.sign_token, q: token })) : act.say('Choose the date you would like us to come.')} />
        </>
      ) : q.day_passed ? (
        <>
          <P>{`The day you picked, ${longDay(q.chosen_date)}, has passed. Pick a new day. Your price and your signature stay as they are.`}</P>
          <DateField label="New day" value={date === q.chosen_date ? '' : date} onChange={setDate} min={q.min_date} />
          <Msg m={act.msg} />
          <Button title="Save the new day" busy={act.busy} onPress={() => isDay(date) && date !== q.chosen_date ? act.run(() => cl.quoteDay(token, date), reload) : act.say('Choose the new day.')} />
        </>
      ) : q.told ? (
        <P>{`You told us the ${money(toPay(q))} e-Transfer is sent. We check the bank, then book your day and email you.`}</P>
      ) : q.needs_deposit ? (
        <>
          <P>{`Last step: the ${money(q.deposit_cents)} deposit${q.gift_cents ? `, with ${money(q.gift_cents)} already paid by gift card` : ''}${other > 0 ? `, with ${money(other)} already received` : ''}. It counts toward your total; the balance is invoiced when the job is done.`}</P>
          <Msg m={act.msg} />
          <Button title={part > 0 ? `Pay the other ${money(toPay(q))}` : `Pay the ${money(q.deposit_cents)} deposit`} busy={act.busy} onPress={() => act.run(() => cl.quoteDeposit(token), (d) => go('ClientPay', { token: d.pay_token }))} />
        </>
      ) : null}
      {!q.signed_at && !q.override_cents ? <>
        <Button kind="quiet" title="Have a promo or prize code?" onPress={() => setOpen(open === 'code' ? '' : 'code')} />
        {open === 'code' ? <><Field label="Code" value={promo} onChangeText={setPromo} maxLength={20} autoCapitalize="characters" autoComplete="off" /><Msg m={code.msg} /><Button kind="quiet" title="Apply code" busy={code.busy} onPress={() => code.run(() => cl.quoteCode(token, promo), reload)} /></> : null}
      </> : null}
      {!q.signed_at ? <>
        <Button kind="quiet" title="Not for you?" onPress={() => setOpen(open === 'decline' ? '' : 'decline')} />
        {open === 'decline' ? <><Field label="What would make it work? (optional)" value={why} onChangeText={setWhy} multiline maxLength={500} /><Msg m={no.msg} /><Button kind="quiet" title="Decline this quote" busy={no.busy} onPress={() => no.run(() => cl.quoteDecline(token, why), reload)} /></> : null}
      </> : null}
    </Card>
  );
}

/** A booked job whose deposit was taken back: it still has to come in. */
function DepositBack({ q, token }: { q: QuoteView; token: string }) {
  const go = useGo(); const act = useAct(); const left = money(toPay(q));
  if (q.told) return <P>{`You told us the ${left} e-Transfer is sent. We check the bank and email you a receipt.`}</P>;
  return <><P>{`Your day is kept. The ${left} deposit still has to come in.`}</P><Msg m={act.msg} /><Button title={`Pay the ${left} deposit`} busy={act.busy} onPress={() => act.run(() => cl.quoteDeposit(token), (d) => go('ClientPay', { token: d.pay_token }))} /></>;
}

/** A quote that is not open: what happened, and one tap to ask for it again. */
function Closed({ q, token, reload }: { q: QuoteView; token: string; reload: () => Promise<void> }) {
  const act = useAct();
  return (
    <Card>
      <H2>{q.status === 'pending' ? 'We are updating this quote' : 'This quote is closed'}</H2>
      <P>{q.status === 'pending' ? 'We are preparing a new version. It comes by email, and this page shows it at once.' : q.status === 'declined' ? 'You declined it. Changed your mind? Ask for it again and we check the price and send a fresh one.' : q.status === 'withdrawn' ? 'We took it back, so it cannot be booked. Ask for it again and we send a fresh one.' : 'Its last day has passed. Ask for it again and we check the price and send a fresh one.'}</P>
      {q.status === 'pending' ? null : q.asked_again ? <P>You asked for a fresh quote. We send it by email within one business day.</P>
        : <><Msg m={act.msg} /><Button title="Send me a fresh quote" busy={act.busy} onPress={() => act.run(() => cl.quoteAgain(token), reload)} /></>}
    </Card>
  );
}

/** Your quote, by the private link in the quote email: the work and the price, then the steps to book. Works signed out. */
export function ClientQuote({ token }: { token: string }) {
  const go = useGo(); const s = useLoad(() => cl.quote(token), [token]); const { c } = useTheme();
  return (
    <Loaded s={s}>{(q) => {
      const first = (q.name ?? '').split(' ')[0]; const addr = addressLine(q.address);
      const rows: Array<[string, string]> = [
        ...q.lines.map((l) => [`${l.label}${Number(l.quantity) !== 1 ? ` (${Number(l.quantity)} x ${money(l.unit_cents)})` : ''}`, money(l.total_cents)] as [string, string]),
        ...(q.rush_cents ? [[`Rush, ${q.rush_pct}%`, money(q.rush_cents)] as [string, string]] : []),
        ...(q.discount_cents ? [[q.discount_label ?? 'Discount', `minus ${money(q.discount_cents)}`] as [string, string]] : []),
        ...(q.override_cents ? [['Your price', money(q.override_cents)] as [string, string]] : []),
        [`HST ${q.tax_rate_bp / 100}%`, money(q.tax_cents)], ['Total', money(q.total_cents)], ...(q.gift_cents ? [['Paid by gift card', money(q.gift_cents)] as [string, string]] : []), ...(q.deposit_cents ? [['Deposit to book', money(q.deposit_cents)] as [string, string]] : [])
      ];
      return (
        <Screen>
          <Title>{`Quote ${q.number}`}</Title>
          <P quiet>{first ? `Thanks, ${first}. Here is your quote for ${q.service.toLowerCase()}.` : `Here is your quote for ${q.service.toLowerCase()}.`}</P>
          <Card>
            <H2>The work and the price</H2>
            {addr ? <P quiet>At {addr}</P> : null}
            <Facts rows={rows} />
            {q.note ? <View style={{ padding: space.m, borderRadius: radius.inner, backgroundColor: c.surface }}><P>{q.note}</P></View> : null}
            {q.open && q.expires_at ? <P quiet>This quote is open until {dateTo(q.expires_at)}.</P> : null}
          </Card>
          {q.status === 'accepted' ? <Card><H2>You are booked</H2><P>{`Job ${q.job_number} is booked${q.chosen_date ? ` for ${shortDay(q.chosen_date)}` : ''}. We email you the crew and the arrival window before the day.`}</P><P>Follow it, ask for changes and pay the balance in your account.</P>{q.deposit_back ? <DepositBack q={q} token={token} /> : null}{q.job_number ? <Button kind="quiet" title="Open your account" onPress={() => go('ClientHome')} /> : null}</Card>
            : !q.open ? <Closed q={q} token={token} reload={s.load} />
            : <Booking q={q} token={token} reload={s.load} />}
          {q.gift_ok ? <GiftUse on="quote" token={token} reload={s.load} /> : null}
          {q.updates.length ? <Section title="Updates">{q.updates.map((u, i) => <Text key={i} style={{ fontSize: type.small, color: c.text }}><Text style={{ color: c.text2 }}>{dateTo(u.at)}</Text> {u.label}</Text>)}</Section> : null}
          <P>Questions about the price or the date? Reply to the quote email.</P>
        </Screen>
      );
    }}</Loaded>
  );
}
