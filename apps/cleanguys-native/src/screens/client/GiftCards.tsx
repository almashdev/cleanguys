import { useState } from 'react';
import { Button, Card, Field, H2, P } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { money } from '../../api';
import { giftChoices, type GiftShop } from '../../api/client';
import { useGo } from '../../nav';
import { DateField } from '../../ui/fields';
import { torontoToday } from '../../ui/month';
import { GIFT_CODE } from './GiftUse';
import { Choice, Loaded, Msg, cl, useAct, useLoad } from './parts';
import { Title } from '../../ui/title';

const EMPTY = { other: '', to_name: '', to_email: '', message: '', send_on: '', buyer_name: '', buyer_email: '' };
/** Buy a gift card: the amount, who it is for, and the day it is emailed. Paid on the next page. */
function Buy({ s }: { s: GiftShop }) {
  const go = useGo(); const act = useAct(); const choices = giftChoices(s);
  const [amount, setAmount] = useState(String(choices[0] ?? 'other')); const [f, setF] = useState(EMPTY);
  const set = (k: keyof typeof EMPTY) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const missing = [...(amount === 'other' && !f.other.trim() ? ['the amount'] : []), ...(f.to_email.trim() ? [] : ['their email']), ...(f.buyer_name.trim() ? [] : ['your name']), ...(f.buyer_email.trim() ? [] : ['your email'])];
  const buy = () => missing.length ? act.say(`Add ${missing.length > 1 ? `${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]}` : missing[0]}.`)
    : act.run(() => cl.giftBuy({ amount: amount === 'other' ? f.other : amount, buyer_name: f.buyer_name, buyer_email: f.buyer_email, to_name: f.to_name, to_email: f.to_email, message: f.message, send_on: f.send_on }), (d) => go('ClientPay', { token: d.pay_token }), () => '');
  return (
    <>
      <Choice label="Amount" value={amount} options={[...choices.map((d) => ({ value: String(d), label: `$${d}` })), { value: 'other', label: 'Other' }]} onChange={setAmount} />
      {amount === 'other' ? <Field label={`Your amount, ${money(s.min_cents)} to ${money(s.max_cents)}`} value={f.other} onChangeText={set('other')} keyboardType="decimal-pad" maxLength={12} /> : null}
      <Field label="Their name" value={f.to_name} onChangeText={set('to_name')} maxLength={120} autoComplete="off" />
      <Field label="Their email" value={f.to_email} onChangeText={set('to_email')} keyboardType="email-address" autoCapitalize="none" autoComplete="off" maxLength={200} />
      <Field label="A message for them (optional)" value={f.message} onChangeText={set('message')} multiline maxLength={300} />
      <DateField label="Day to email it" value={f.send_on} onChange={set('send_on')} min={torontoToday()} optional empty="Today" />
      <Field label="Your name" value={f.buyer_name} onChangeText={set('buyer_name')} autoComplete="name" textContentType="name" maxLength={120} />
      <Field label="Your email, for the receipt" value={f.buyer_email} onChangeText={set('buyer_email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" maxLength={200} />
      <Msg m={act.msg} />
      <Button title="Continue to payment" busy={act.busy} onPress={buy} />
    </>
  );
}
function Balance() {
  const act = useAct(); const [code, setCode] = useState('');
  return (
    <Card>
      <H2>Check a balance</H2>
      <Field label="Gift card code" value={code} onChangeText={setCode} {...GIFT_CODE} />
      <Msg m={act.msg} />
      <Button kind="quiet" title="Check" busy={act.busy} onPress={() => code.trim() ? act.run(() => cl.giftBalance(code.trim())) : act.say('Type the code from the gift card email.')} />
      <P quiet>To use it, type the code on your quote after you sign, or on your invoice.</P>
    </Card>
  );
}
/** Gift cards (/gift-cards): buy one, or check what is left on one. With sales off, the balance check stays. */
export function GiftCards() {
  const s = useLoad(cl.gifts);
  return (
    <Loaded s={s}>{(g) => (
      <Screen>
        <Title>Gift cards</Title>
        <P quiet>Good for any CleanGuys service. Emailed on the day you choose. It never expires.</P>
        <Card><H2>Buy a gift card</H2>{g.on ? <Buy s={g} /> : <P>Gift cards are not on sale right now. A card you already have still works.</P>}</Card>
        <Balance />
      </Screen>
    )}</Loaded>
  );
}
