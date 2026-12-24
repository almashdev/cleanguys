import { useState } from 'react';
import { Linking, View } from 'react-native';
import { space } from '@almash/kit/native-app/theme';
import * as ExpoLinking from 'expo-linking';
import { Badge, Button, Card, Field, H1, H2, Note, P } from '@almash/kit/native-app/ui';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';
import { quoteMissing } from '../../api/client';
import { useGo } from '../../nav';
import { DateField } from '../../ui/fields';
import { torontoToday } from '../../ui/month';
import { Check, Choice, Form, Loaded, Msg, cl, useAct, useLoad } from './parts';

/** Get your free estimate: the website's /quote form. Works signed out; a prize code in the link goes in the details. */
export function ClientQuoteForm() {
  const o = useLoad(cl.quoteOptions); const go = useGo(); const act = useAct(); const url = ExpoLinking.useURL();
  const code = /[?&]code=(CG[A-Za-z0-9]{6})(?:&|$)/.exec(url ?? '')?.[1];
  const [f, setF] = useState({ name: '', phone: '', email: '', service: '', property_type: 'house', address: '', city: '', postal: '', preferred_date: '', message: code ? `Prize code ${code}` : '', consent_marketing: false });
  const [sent, setSent] = useState<{ number: string; token: string; message: string; area: boolean | null } | null>(null);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  async function send() {
    const missing = quoteMissing(f);
    if (missing.length) return act.say(missing.join(' '));
    await act.run(() => cl.quoteRequest(f), (d) => setSent({ number: d.number, token: d.token, message: d.message, area: d.in_service_area }), () => '');
  }
  return (
    <Loaded s={o}>{(opt) => sent ? (
      <Form>
        <H1>{sent.area === false ? 'Request saved' : 'Thanks for your request'}</H1>
        <P>{sent.message}</P>
        <P>{`Your request number is ${sent.number}.`}</P>
        <Button title="See your request" onPress={() => go('MyRequest', { token: sent.token })} />
      </Form>
    ) : (
      <Form>
        <H1>{opt.copy.title}</H1>
        <P quiet>{opt.copy.intro}</P>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{opt.copy.trust.map((t) => <Badge key={t}>{t}</Badge>)}</View>
        <Card>
          <Field label="Full name (required)" value={f.name} onChangeText={set('name')} autoComplete="name" textContentType="name" placeholder="Your full name" />
          <Field label="Phone number" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="(416) 555-0123" />
          <Field label="Email address" value={f.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" placeholder="you@example.com" />
          {isAppleRelay(f.email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
          <P quiet>Give us a phone number, an email address, or both.</P>
          <Choice label="Property type" value={f.property_type} options={[{ value: 'house', label: 'Residential' }, { value: 'commercial', label: 'Commercial' }]} onChange={set('property_type')} />
          <Choice label="Service needed (required)" value={f.service} options={opt.services.map((s) => ({ value: s.slug, label: s.name }))} onChange={set('service')} />
          <Field label="Street address" value={f.address} onChangeText={set('address')} autoComplete="street-address" textContentType="streetAddressLine1" placeholder="123 Main Street" />
          <Field label="City" value={f.city} onChangeText={set('city')} textContentType="addressCity" placeholder="Toronto" />
          <Field label="Postal code" value={f.postal} onChangeText={set('postal')} autoCapitalize="characters" textContentType="postalCode" placeholder="M4C 1A1" />
          <DateField label="Preferred date" value={f.preferred_date} onChange={set('preferred_date')} min={torontoToday()} optional empty="No preference" />
          <Field label="Details" value={f.message} onChangeText={set('message')} multiline maxLength={2000} placeholder="Tell us about the property and what you need." />
          <Check on={f.consent_marketing} onChange={(v) => setF((x) => ({ ...x, consent_marketing: v }))}>{opt.copy.offers}</Check>
        </Card>
        <Msg m={act.msg} />
        <Button title="Send My Request" onPress={send} busy={act.busy} />
        <P quiet>We use your details to prepare your quote.</P>
        <Card>
          <H2>{opt.copy.callTitle}</H2>
          <P>{opt.copy.callBody}</P>
          <Button title={opt.phone_display} onPress={() => Linking.openURL(`tel:${opt.phone}`)} />
          <Button kind="quiet" title="WhatsApp Us" onPress={() => Linking.openURL(`https://wa.me/${opt.phone.replace(/\D/g, '')}`)} />
        </Card>
      </Form>
    )}</Loaded>
  );
}
