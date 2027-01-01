import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import * as ExpoLinking from 'expo-linking';
import { Button, Field, H2, Note, P, Pressy, success } from '@almash/kit/native-app/ui';
import { HIT, space, type, useTheme } from '@almash/kit/native-app/theme';
import { useUnsentForm } from '@almash/kit/leads/app';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';
import { quoteMissing, sentBy, type QuoteOptions } from '../../api/client';
import { useToTop } from '../../guide-scroll';
import { keepSentBy, keptSentBy } from '../../local';
import type { ViewRef } from '../../rn-types';
import { unsent } from '../../unsent';
import { Check, cl } from '../client/parts';
import { EstimateBox, hasExtra, PropertyFields, Sent, ServiceTiles, sendPhotos, useWork } from './work';

const STEPS = ['Work', 'Property', 'Contact'];
const HEADS = ['What do you need done?', 'Tell us about the property', 'How do we reach you?'];

/** The website's quote form: the work, the property, how to reach you. Every step stays in this component, so nothing typed
 *  is lost going back and forth or folding the phone. A friend's or a partner's code from the link that opened the app fills in. */
export function QuoteSteps({ opt, service, city, property, message = '', open }: { opt: QuoteOptions; service?: string; city?: string; property?: string; message?: string; open: (href: string) => void }) {
  const { c } = useTheme(); const url = ExpoLinking.useURL(); const top = useRef<ViewRef>(null); const toTop = useToTop(top);
  const w = useWork(opt, { ...(service && opt.services.some((s) => s.slug === service) ? { services: [service] } : {}), ...(city ? { city } : {}), ...(property ? { property_type: property } : {}) });
  const [step, setStep] = useState(w.work.services.length ? 1 : 0); const [f, setF] = useState({ name: '', phone: '', email: '', message, ref: '', consent_marketing: false });
  const [friend, setFriend] = useState<{ code: string; percent: number } | null>(null); const [busy, setBusy] = useState(false); const [problems, setProblems] = useState<string[]>([]);
  const [sent, setSent] = useState<{ number: string; token: string; message: string; area: boolean | null; quote?: string; mailed?: boolean } | null>(null); const [count, setCount] = useState(0);
  const set = (k: 'name' | 'phone' | 'email' | 'message' | 'ref') => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const keep = useUnsentForm(unsent, 'quote', '/quote', f);
  // the code of the link that opened the app, or of an earlier one kept on this phone
  useEffect(() => {
    let live = true;
    (async () => {
      const by = { ...(await keptSentBy()), ...sentBy(url) };
      if (live && by.ref) setF((x) => ({ ...x, ref: x.ref || by.ref! }));
      const r = by.friend ? await cl.friend(by.friend) : null;
      if (live && r?.ok && r.data) setFriend({ code: by.friend!, percent: r.data.percent });
    })().catch(() => undefined);
    return () => { live = false; };
  }, [url]);

  const go = (to: number) => { setProblems([]); setStep(to); setTimeout(toTop, 50); };
  async function next() {
    if (step === 0) { if (w.work.services.length) go(1); else setProblems(['Add the service you need.']); return; }
    if (step === 1) { go(2); return; }
    const missing = quoteMissing({ ...f, services: w.work.services });
    if (missing.length) { setProblems(missing); return; }
    setProblems([]); setBusy(true);
    const r = await cl.quoteRequest({ ...w.body, ...f, ref: f.ref.trim(), friend: friend?.code ?? '' });
    setBusy(false);
    if (!r.ok) { setProblems([r.error]); return; }
    keep.sent(); success(); keepSentBy(null);
    // the photos go behind the person, who may leave this page
    if (r.data.token) { sendPhotos(r.data.token, w.photos); setCount(w.photos.length); } setSent({ number: r.data.number, token: r.data.token, message: r.data.message, area: r.data.in_service_area, quote: r.data.quote?.token, mailed: !!r.data.quote });
    if (r.data.quote?.token) { open(`/q/${r.data.quote.token}`); return; } setTimeout(toTop, 50);
  }

  if (sent) return (
    <View ref={top} collapsable={false}>
      <Sent title={sent.quote ? 'One step left' : sent.mailed ? 'Your quote is in your email' : sent.area === false ? 'Request saved' : 'Thanks for your request'} message={sent.message} number={sent.number} token={sent.token} count={count}>{sent.quote ? <Button title="Pick my day and book" onPress={() => open(`/q/${sent.quote}`)} /> : null}{sent.token ? <Button kind={sent.quote ? 'quiet' : undefined} title="See your request" onPress={() => open(`/my-request/${sent.token}`)} /> : null}</Sent>
    </View>
  );
  return (
    <View ref={top} collapsable={false} style={{ gap: space.l }}>
      {friend ? <Note kind="ok">{`A friend sent you: ${friend.percent}% off your first job with CleanGuys. It comes off your quote by itself.`}</Note> : null}
      <View style={{ flexDirection: 'row', gap: space.s }}>{STEPS.map((s, i) => {
        const off = i > step && !w.work.services.length;
        return (
          <Pressy key={s} label={`Step ${i + 1}, ${s}${i === step ? ', this step' : off ? ', choose a service first' : ''}`} disabled={i === step || off} onPress={() => go(i)} style={{ flex: 1 }}>
            <View style={{ minHeight: HIT, justifyContent: 'flex-end', gap: space.xs }}>
              <Text style={{ fontSize: type.small, fontWeight: i === step ? '700' : '500', color: i === step ? c.text : c.text2 }}>{`${i + 1}. ${s}`}</Text>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: i <= step ? c.ink : c.surface }} />
            </View>
          </Pressy>
        );
      })}</View>
      <H2>{HEADS[step]!}</H2>
      {step === 0 ? <ServiceTiles w={w} opt={opt} /> : null}
      {step === 1 ? <PropertyFields w={w} opt={opt}><Field label="Details (optional)" value={f.message} onChangeText={set('message')} multiline maxLength={2000} placeholder="Anything we should know about the work." /></PropertyFields> : null}
      {step === 2 ? <>
        <Field label="Full name" value={f.name} onChangeText={set('name')} onBlur={keep.left} autoComplete="name" textContentType="name" placeholder="Your full name" />
        <Field label="Phone number" value={f.phone} onChangeText={set('phone')} onBlur={keep.left} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="(416) 555-0123" />
        <Field label="Email address" value={f.email} onChangeText={set('email')} onBlur={keep.left} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" placeholder="you@example.com" />
        {isAppleRelay(f.email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null}
        <P quiet>Give us a phone number, an email address, or both.</P>
        <Field label="Referral code (optional)" value={f.ref} onChangeText={set('ref')} autoCapitalize="characters" autoComplete="off" autoCorrect={false} maxLength={6} />
        <Check on={f.consent_marketing} onChange={(v) => setF((x) => ({ ...x, consent_marketing: v }))}>{opt.copy.offers}</Check>
      </> : null}
      {step > 0 ? <EstimateBox w={w} extra={hasExtra(f.message)} /> : null}
      {problems.length ? <View style={{ gap: space.xs }}>{problems.map((p) => <Note key={p} kind="bad">{p}</Note>)}</View> : null}
      <Button title={step < 2 ? 'Next' : w.estimate?.set && !hasExtra(f.message) && w.work.address.trim() && w.work.city.trim() && f.email.trim() ? 'Continue to booking' : 'Send my request'} busy={busy} onPress={next} />
      {step > 0 ? <Button kind="quiet" title="Back" onPress={() => go(step - 1)} /> : null}
      {step === 2 ? <><P quiet>We use your details to prepare your quote. See our privacy policy.</P><Button kind="quiet" title="Privacy policy" onPress={() => open('/privacy')} /></> : null}
    </View>
  );
}
