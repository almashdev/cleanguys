import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { ScrollView, Switch, Text, View } from 'react-native';
import { Button, Card, Field, H2, Note, P, Row, Sheet, success } from '@almash/kit/native-app/ui';
import { space, useTheme } from '@almash/kit/native-app/theme';
import type { Answer } from '../../api';
import { nextDays, publicApi, quoteProblems, type FormDone, type FormSpec, type Option } from '../../api/public';
import { api } from '../../session';
import { extrasApi } from '../../api/extras';
import { APPLE_RELAY_NOTE, isAppleRelay } from '@almash/kit/forms/apple-relay';

/** An Apple Hide My Email address may not get our emails: say so under the field (REQ-103). */
const RelayNote = ({ email }: { email: string }) => (isAppleRelay(email) ? <Note kind="warn">{APPLE_RELAY_NOTE}</Note> : null);

// The public forms, native: the quote request, the contact message, the subcontractor application, a partner site's quote
// request and the partner address box. They post to the same routes the signed-out site forms reach (server:
// src/features/mobile/slices/public.ts), and what was typed stays when a send fails.
const pub = publicApi(api.call);
type Values = Record<string, string>;

function useForm(initial: Values) {
  const [v, setV] = useState<Values>(initial);
  const set = (k: string) => (t: string) => setV((x) => ({ ...x, [k]: t }));
  return { v, set, setV };
}
/** Run a send: busy while it works, the problem in words when it fails, the answer when it works. */
function useSend() {
  const [busy, setBusy] = useState(false); const [problems, setProblems] = useState<string[]>([]); const [done, setDone] = useState<FormDone | null>(null);
  async function send(check: string[], call: () => Promise<Answer<FormDone>>) {
    if (check.length) { setProblems(check); return; }
    setProblems([]); setBusy(true);
    const r = await call();
    setBusy(false);
    if (r.ok) { success(); setDone(r.data); } else setProblems([r.error]);
  }
  return { busy, problems, done, send };
}
function Problems({ list }: { list: string[] }) {
  return list.length ? <View style={{ gap: space.xs }}>{list.map((p) => <Note key={p} kind="bad">{p}</Note>)}</View> : null;
}
function Thanks({ done, title, open }: { done: FormDone; title: string; open: (href: string) => void }) {
  return (
    <Card>
      <H2>{title}</H2>
      <P>{done.message}</P>
      {done.number ? <P>Your request number is {done.number}.</P> : null}
      {done.token ? <Button kind="quiet" title="See your request" onPress={() => open(`/my-request/${done.token}`)} /> : null}
    </Card>
  );
}
function Pick({ label, value, options, onPick, empty }: { label: string; value: string; options: Array<{ value: string; label: string }>; onPick: (v: string) => void; empty: string }) {
  const [open, setOpen] = useState(false);
  const shown = options.find((o) => o.value === value)?.label ?? empty;
  return (
    <View style={{ gap: space.xs }}>
      <Text accessibilityRole="header" style={{ fontSize: 13, fontWeight: '600', color: useTheme().c.text2 }}>{label}</Text>
      <Button kind="quiet" title={shown} onPress={() => setOpen(true)} />
      <Sheet open={open} onClose={() => setOpen(false)} title={label}>
        <ScrollView style={{ maxHeight: 360 }}>
          {options.map((o) => <Row key={o.value || 'none'} title={o.label} trailing={o.value === value ? 'Chosen' : undefined} onPress={() => { onPick(o.value); setOpen(false); }} />)}
        </ScrollView>
      </Sheet>
    </View>
  );
}
const DatePick = ({ label, value, onPick }: { label: string; value: string; onPick: (v: string) => void }) => (
  <Pick label={label} value={value} empty="Choose a day (optional)" onPick={onPick} options={[{ value: '', label: 'No preference' }, ...nextDays(new Date())]} />
);
function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.m, minHeight: 44 }}>
      <Text style={{ flex: 1, fontSize: 16, color: c.text }}>{label}</Text>
      <Switch value={on} onValueChange={onChange} accessibilityLabel={label} />
    </View>
  );
}
const Stack = ({ children }: { children: ReactNode }) => <View style={{ gap: space.m }}>{children}</View>;

// ---- quote ----------------------------------------------------------------------------------------------------------------
function QuoteForm({ spec, open }: { spec: Extract<FormSpec, { kind: 'quote' }>; open: (href: string) => void }) {
  const { v, set } = useForm({ name: '', phone: '', email: '', service: spec.service ?? '', address: '', city: spec.city ?? '', postal: '', date: '', message: '' });
  const [commercial, setCommercial] = useState(spec.propertyType === 'commercial'); const [offers, setOffers] = useState(false);
  const s = useSend();
  if (s.done) return <Thanks done={s.done} title={s.done.in_service_area === false ? 'Request saved' : 'Thanks for your request'} open={open} />;
  return (
    <Stack>
      <Field label="Full name" value={v.name} onChangeText={set('name')} autoComplete="name" textContentType="name" placeholder="Your full name" />
      <Field label="Phone number" value={v.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" placeholder="(416) 555-0123" />
      <Field label="Email address" value={v.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" placeholder="you@example.com" />
      <RelayNote email={v.email} />
      <P quiet>Give us a phone number, an email address, or both.</P>
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <View style={{ flex: 1 }}><Button kind={commercial ? 'quiet' : 'primary'} title="Residential" onPress={() => setCommercial(false)} /></View>
        <View style={{ flex: 1 }}><Button kind={commercial ? 'primary' : 'quiet'} title="Commercial" onPress={() => setCommercial(true)} /></View>
      </View>
      <Pick label="Service needed" value={v.service} empty="Select a service" onPick={set('service')} options={spec.services.map((x) => ({ value: x.slug, label: x.name }))} />
      <Field label="Street address" value={v.address} onChangeText={set('address')} autoComplete="street-address" textContentType="streetAddressLine1" placeholder="123 Main Street" />
      <Field label="City" value={v.city} onChangeText={set('city')} autoComplete="postal-address-locality" textContentType="addressCity" placeholder="Toronto" />
      <Field label="Postal code" value={v.postal} onChangeText={set('postal')} autoCapitalize="characters" autoComplete="postal-code" textContentType="postalCode" placeholder="M4C 1A1" />
      <DatePick label="Preferred date" value={v.date} onPick={set('date')} />
      <Field label="Details" value={v.message} onChangeText={set('message')} multiline maxLength={2000} placeholder="Tell us about the property and what you need." />
      <Toggle label="Email me seasonal reminders and offers from CleanGuys. You can unsubscribe at any time." on={offers} onChange={setOffers} />
      <Problems list={s.problems} />
      <Button title="Send My Request" busy={s.busy} onPress={() => s.send(quoteProblems(v as { name: string; phone: string; email: string; service: string }), () => pub.quote({ name: v.name, phone: v.phone, email: v.email, service: v.service, property_type: commercial ? 'commercial' : 'house', address: v.address, city: v.city, postal: v.postal, preferred_date: v.date, message: v.message, consent_marketing: offers }))} />
      <P quiet>We use your details to prepare your quote. See our privacy policy.</P>
      <Button kind="quiet" title="Privacy policy" onPress={() => open('/privacy')} />
    </Stack>
  );
}

// ---- contact --------------------------------------------------------------------------------------------------------------
function ContactForm() {
  const { v, set } = useForm({ name: '', phone: '', email: '', message: '' });
  const s = useSend();
  if (s.done) return <Card><P>{s.done.message}</P></Card>;
  const check = [...(!v.email.trim() && !v.phone.trim() ? ['Add a phone number or an email address.'] : []), ...(v.message.trim().length < 5 ? ['Write your message.'] : [])];
  return (
    <Stack>
      <Field label="Name" value={v.name} onChangeText={set('name')} autoComplete="name" textContentType="name" />
      <Field label="Phone number" value={v.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
      <Field label="Email address" value={v.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
      <RelayNote email={v.email} />
      <Field label="Message" value={v.message} onChangeText={set('message')} multiline maxLength={2000} />
      <Problems list={s.problems} />
      <Button title="Send message" busy={s.busy} onPress={() => s.send(check, () => pub.contact({ name: v.name, email: v.email, phone: v.phone, message: v.message }))} />
    </Stack>
  );
}

// ---- subcontractor application ------------------------------------------------------------------------------------------
/** The deep link's referral and tracked-link tags for the application (?from=...&utm_source=...), set by the screen. */
export const ApplyTracking = createContext<{ from: string; utm: Record<string, string> }>({ from: '', utm: {} });
function ApplyForm({ spec }: { spec: Extract<FormSpec, { kind: 'apply' }> }) {
  const { v, set, setV } = useForm({ company: '', contact: '', email: '', phone: '', years: '', crew: '', about: '' });
  const [svc, setSvc] = useState<string[]>([]); const [areas, setAreas] = useState<string[]>([]);
  const s = useSend();
  const track = useContext(ApplyTracking);
  // a referral from Sales fills in what we already know; what the person has typed already is never overwritten
  useEffect(() => {
    if (!track.from) return;
    let live = true;
    extrasApi(api.call).referral(track.from).then((r) => {
      const d = r.ok ? r.data : null; if (!live || !d) return;
      setV((x) => ({ ...x, contact: x.contact || d.contact || '', email: x.email || d.email || '', phone: x.phone || d.phone || '' }));
      if (d.service && spec.services.some((o) => o.slug === d.service)) setSvc((l) => (l.includes(d.service!) ? l : [...l, d.service!]));
      if (d.area && spec.areas.some((o) => o.slug === d.area)) setAreas((l) => (l.includes(d.area!) ? l : [...l, d.area!]));
    }).catch(() => undefined);
    return () => { live = false; };
  }, [track.from]); // eslint-disable-line react-hooks/exhaustive-deps
  const flip = (list: string[], set: (l: string[]) => void, slug: string) => set(list.includes(slug) ? list.filter((x) => x !== slug) : [...list, slug]);
  if (s.done) return <Card><P>{s.done.message}</P></Card>;
  const check = [...(!v.company.trim() || !v.contact.trim() ? ['Add your company name and your name.'] : []), ...(!v.email.trim() || !v.phone.trim() ? ['Add your email address and phone number.'] : [])];
  const group = (title: string, opts: Option[], on: string[], set: (l: string[]) => void) => (
    <View style={{ gap: space.xs }}><H2>{title}</H2>{opts.map((o) => <Toggle key={o.slug} label={o.name} on={on.includes(o.slug)} onChange={() => flip(on, set, o.slug)} />)}</View>
  );
  return (
    <Stack>
      <Field label="Company name" value={v.company} onChangeText={set('company')} autoComplete="organization" />
      <Field label="Your name" value={v.contact} onChangeText={set('contact')} autoComplete="name" textContentType="name" />
      <Field label="Email" value={v.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
      <RelayNote email={v.email} />
      <Field label="Phone" value={v.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
      <Field label="Years in business" value={v.years} onChangeText={set('years')} keyboardType="number-pad" maxLength={2} />
      <Field label="People on your crew" value={v.crew} onChangeText={set('crew')} keyboardType="number-pad" maxLength={3} />
      {group('Services you do', spec.services, svc, setSvc)}
      {group('Areas you work in', spec.areas, areas, setAreas)}
      <Field label="Tell us about your company (optional)" value={v.about} onChangeText={set('about')} multiline maxLength={1000} />
      <Problems list={s.problems} />
      <Button title="Send my application" busy={s.busy} onPress={() => s.send(check, () => pub.apply({ company: v.company, contact: v.contact, email: v.email, phone: v.phone, services: svc, areas, years: v.years, crew_size: v.crew, about: v.about, from: track.from, utm: track.utm, referrer: 'app' }))} />
    </Stack>
  );
}

// ---- a partner site's quote request -------------------------------------------------------------------------------------------
function PartnerForm({ spec }: { spec: Extract<FormSpec, { kind: 'partner' }> }) {
  const { v, set } = useForm({ service: spec.chosen ?? '', name: '', email: '', phone: '', date: '', address: '', city: '', postal: '', notes: '' });
  const s = useSend();
  if (s.done) return <Card><P>{s.done.message}</P></Card>;
  const check = [...(!v.service ? ['Choose a service.'] : []), ...(!v.name.trim() || !v.email.trim() ? ['Add your name and your email address.'] : []), ...(!v.address.trim() ? ['Add the property address.'] : [])];
  return (
    <Stack>
      <Pick label="Service" value={v.service} empty="Choose a service" onPick={set('service')} options={spec.services.map((x) => ({ value: x.slug, label: x.name }))} />
      <Field label="Your name" value={v.name} onChangeText={set('name')} autoComplete="name" textContentType="name" />
      <Field label="Email" value={v.email} onChangeText={set('email')} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" />
      <RelayNote email={v.email} />
      <Field label="Phone (optional)" value={v.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
      <DatePick label="Preferred date (optional)" value={v.date} onPick={set('date')} />
      <Field label="Property address" value={v.address} onChangeText={set('address')} autoComplete="street-address" textContentType="streetAddressLine1" />
      <Field label="City" value={v.city} onChangeText={set('city')} textContentType="addressCity" />
      <Field label="Postal code" value={v.postal} onChangeText={set('postal')} autoCapitalize="characters" textContentType="postalCode" />
      <Field label="Anything we should know (optional)" value={v.notes} onChangeText={set('notes')} multiline maxLength={2000} />
      <Problems list={s.problems} />
      <Button title="Send my request" busy={s.busy} onPress={() => s.send(check, () => pub.partnerRequest({ host: spec.host, service: v.service, name: v.name, email: v.email, phone: v.phone, preferred_date: v.date, address: v.address, city: v.city, postal: v.postal, notes: v.notes }))} />
    </Stack>
  );
}

// ---- the partner address box (app only) -------------------------------------------------------------------------------------------
const HOST = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;
function PartnerOpen({ open }: { open: (href: string) => void }) {
  const [host, setHost] = useState(''); const [err, setErr] = useState<string | null>(null);
  return (
    <Stack>
      <Field label="Partner site address" value={host} onChangeText={setHost} autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="pro.example.ca" error={err ?? undefined} />
      <Button title="Open site" onPress={() => { const h = host.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, ''); if (!HOST.test(h) || h.length > 253) setErr('Enter the address of the site, for example pro.example.ca.'); else { setErr(null); open(`/wl/${h}`); } }} />
    </Stack>
  );
}

export function FormBlock({ spec, open }: { spec: FormSpec; open: (href: string) => void }) {
  switch (spec.kind) {
    case 'quote': return <QuoteForm spec={spec} open={open} />;
    case 'contact': return <ContactForm />;
    case 'apply': return <ApplyForm spec={spec} />;
    case 'partner': return <PartnerForm spec={spec} />;
    case 'partner_open': return <PartnerOpen open={open} />;
  }
}
