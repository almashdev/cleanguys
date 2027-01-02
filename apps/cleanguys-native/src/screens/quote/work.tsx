import { useEffect, useState, type ReactNode } from 'react';
import { Image, Text, View } from 'react-native';
import { Card, Field, Note, P, Pressy } from '@almash/kit/native-app/ui';
import { HIT, radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import { answersFor, asksFor, askWords, rangeText, type Details, type Estimate, type QuoteOptions, type QuoteWork } from '../../api/client';
import { DateField } from '../../ui/fields';
import { AddressField } from '../../ui/address';
import { Icon } from '../../ui/icons';
import { torontoToday } from '../../ui/month';
import { Choice, cl } from '../client/parts';
import { useUploads } from '@almash/kit/uploads';
import { uploads } from '../../uploads';
import { takePhoto, takePhotos } from '../crew/files';

// The work and the property of a quote request: one set of fields for the public form, the forms inside the pages and the
// client's own form, with the words and the questions of the website's form. The server keeps only the answers it asked for.
export const HOMES = [['house', 'House'], ['townhouse', 'Townhouse'], ['condo', 'Condo'], ['commercial', 'Commercial']].map(([value, label]) => ({ value: value!, label: label! }));
/** Extra work in the details is not in a set price (the site's hasExtra). */
export const hasExtra = (message: string): boolean => message.replace(/prize code CG[A-Z0-9]{6}/gi, '').trim() !== '';
const EMPTY: QuoteWork = { services: [], details: {}, property_type: 'house', address: '', city: '', postal: '', preferred_date: '', access_notes: '' };

/** What is typed about the work, the photos beside it, and the price range for the answers so far. */
export function useWork(opt: QuoteOptions | null, start: Partial<QuoteWork> = {}) {
  const [work, setWork] = useState<QuoteWork>({ ...EMPTY, ...start }); const [photos, setPhotos] = useState<string[]>([]); const [found, setFound] = useState<{ key: string; estimate: Estimate | null } | null>(null);
  const asks = opt ? asksFor(opt, work.services) : [];
  const details = answersFor(asks, work.details);
  const ask = { services: work.services, details, property_type: work.property_type };
  const key = JSON.stringify(ask);
  // the range for these answers, only when an Admin has filled in the rates; an answer that comes back late is not shown
  useEffect(() => {
    if (!work.services.length) return;
    let live = true;
    const t = setTimeout(() => { cl.estimate(JSON.parse(key) as typeof ask).then((r) => { if (live) setFound({ key, estimate: r.ok ? r.data.estimate : null }); }).catch(() => undefined); }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (p: Partial<QuoteWork>) => setWork((x) => ({ ...x, ...p }));
  return { work, set, asks, photos, setPhotos, estimate: found && work.services.length ? found.estimate : null, body: { ...work, details } };
}
export type Work = ReturnType<typeof useWork>;

/** Every service as a box to tick, one or more. */
export function ServiceTiles({ w, opt }: { w: Work; opt: QuoteOptions }) {
  const { c } = useTheme(); const on = w.work.services;
  return (
    <View style={{ gap: space.s }}>
      <P quiet>Choose one or more.</P>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{opt.services.map((s) => {
        const yes = on.includes(s.slug);
        return (
          <Pressy key={s.slug} label={`${s.name}${s.from ? `, ${s.from}` : ''}${yes ? ', chosen' : ''}`} onPress={() => w.set({ services: yes ? on.filter((x) => x !== s.slug) : [...on, s.slug] })} style={{ flexGrow: 1, flexBasis: 200 }}>
            <View accessibilityState={{ checked: yes }} style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.m, paddingHorizontal: space.m, paddingVertical: space.s, borderRadius: radius.inner, borderWidth: 1, borderColor: yes ? c.ink : c.line, backgroundColor: yes ? c.surface : c.card }}>
              <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: c.ink, backgroundColor: yes ? c.ink : 'transparent', alignItems: 'center', justifyContent: 'center' }}>{yes ? <Icon name="check" size={16} color={c.onInk} /> : null}</View>
              {/* the price stands under the name: beside it, a narrow tile left the name one letter a line */}
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: type.body, color: c.text, fontWeight: yes ? '700' : '400' }}>{s.name}</Text>
                {s.from ? <Text style={{ fontSize: type.small, color: c.text2 }}>{s.from}</Text> : null}
              </View>
            </View>
          </Pressy>
        );
      })}</View>
    </View>
  );
}

/** The property: its kind, the questions the chosen services ask, the address, a day, photos, what we should know and how to get in. */
export function PropertyFields({ w, opt, children }: { w: Work; opt: QuoteOptions; /** The details field, which each form keeps its own way. */ children: ReactNode }) {
  const { work, set } = w;
  const answer = (k: keyof Details) => (v: string) => set({ details: { ...work.details, [k]: work.details[k] === v ? undefined : v } });
  return (
    <>
      <Choice label="Property type" value={work.property_type} options={HOMES} onChange={(v) => set({ property_type: v })} />
      {w.asks.map((q) => <Choice key={q.key} label={`${q.label} (optional)`} value={work.details[q.key] ?? ''} options={q.options} onChange={answer(q.key)} />)}
      <AddressField label="Street address" value={work.address} onChange={(v) => set({ address: v })} onPick={(x) => set({ address: x.line, city: x.city ?? work.city, postal: x.postal ?? work.postal })} placeholder="123 Main Street" />
      <Field label="City" value={work.city} onChangeText={(v) => set({ city: v })} autoComplete="postal-address-locality" textContentType="addressCity" placeholder="Toronto" />
      <Field label="Postal code" value={work.postal} onChangeText={(v) => set({ postal: v })} autoCapitalize="characters" autoComplete="postal-code" textContentType="postalCode" placeholder="M4C 1A1" />
      <DateField label="Preferred date (optional)" value={work.preferred_date} onChange={(v) => set({ preferred_date: v })} min={torontoToday()} optional empty="No preference" />
      {opt.photos_max ? <PhotoPicker label="Photos" help="A photo of the work helps us price it without a visit." max={opt.photos_max} photos={w.photos} onChange={w.setPhotos} /> : null}
      {children}
      <Field label="Getting in (optional)" value={work.access_notes} onChangeText={(v) => set({ access_notes: v })} multiline maxLength={500} autoComplete="off" placeholder="Gate code, parking, pets" />
      <P quiet>Only the crew that does your job sees this. We never put it in an email or a text.</P>
    </>
  );
}

/** The price range, or the answers it still needs. Nothing when an Admin has set no rates. */
export function EstimateBox({ w, extra }: { w: Work; extra?: boolean }) {
  const { c } = useTheme(); const e = w.estimate;
  if (!e) return null;
  if (!e.lines.length) return <P>{`Answer ${askWords(w.asks, e.needs)} to see a price.`}</P>;
  return (
    <View accessibilityLiveRegion="polite" style={{ gap: space.xs, padding: space.l, borderRadius: radius.inner, backgroundColor: c.surface }}>
      <Text style={{ fontSize: type.small, fontWeight: '600', color: c.text2 }}>{e.set ? 'Your price before HST' : 'Estimate before HST'}</Text>
      <Text style={{ fontSize: type.h2, fontWeight: '700', color: c.text }}>{rangeText(e.low_cents, e.high_cents)}</Text>
      {e.lines.length > 1 || e.lines.some((l) => l.covers) ? e.lines.map((l) => <P key={l.service}>{`${l.service}${l.covers ? ` (${l.covers})` : ''}: ${rangeText(l.low_cents, l.high_cents)}`}</P>) : null}
      <P>{e.set ? extra ? 'You wrote extra details, so we check the price first and send your quote by email.' : `For an address in our area and with your email, you pick your day and sign on the next page. Nothing is booked until you sign.${e.lines.some((l) => l.covers) ? ' Want more than that? Write it in the details and we send you a quote.' : ''}` : `This is an estimate. Your written quote is the price.${e.later.length ? ` Priced in the written quote only: ${e.later.join(', ')}.` : ''}`}</P>
    </View>
  );
}

const SIDE = 96;
/** Photos chosen for a form, with a way to add and to take one off again: where their small copies are. They are sent when the form is. */
export function PhotoPicker({ label, help, max, photos, onChange }: { label: string; help?: string; max: number; photos: string[]; onChange: (p: string[]) => void }) {
  const { c } = useTheme(); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const room = max - photos.length;
  async function add(from: 'camera' | 'library') {
    setBusy(true); setNote('');
    const r = from === 'camera' ? await takePhoto('camera').then((x) => (x && 'data' in x ? { uris: [x.uri] } : x ? { uris: [], error: x.error } : null)) : await takePhotos(room);
    setBusy(false);
    if (r?.uris.length) onChange([...photos, ...r.uris].slice(0, max));
    if (r && 'error' in r && r.error) setNote(r.error);
  }
  return (
    <View style={{ gap: space.s }}>
      <Text style={{ fontSize: type.small, fontWeight: '600', color: c.text2 }}>{`${label} (optional, up to ${max})`}</Text>
      {help ? <P quiet>{help}</P> : null}
      {photos.length ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>{photos.map((p, i) => (
        <View key={p} style={{ gap: space.xs, width: SIDE }}>
          <Image source={{ uri: p }} accessibilityLabel={`Photo ${i + 1}`} style={{ width: SIDE, height: SIDE, borderRadius: radius.inner, backgroundColor: c.surface }} resizeMode="cover" />
          <Pressy label={`Remove photo ${i + 1}`} onPress={() => onChange(photos.filter((_, n) => n !== i))}><View style={{ minHeight: HIT, alignItems: 'center', justifyContent: 'center' }}><Text style={{ fontSize: type.small, fontWeight: '600', color: c.ink }}>Remove</Text></View></Pressy>
        </View>
      ))}</View> : null}
      {room > 0 ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        <PhotoButton title="Take a photo" busy={busy} onPress={() => add('camera')} /><PhotoButton title="Choose photos" busy={busy} onPress={() => add('library')} />
      </View> : null}
      {note ? <Note kind="bad">{note}</Note> : null}
    </View>
  );
}
function PhotoButton({ title, busy, onPress }: { title: string; busy: boolean; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressy label={title} disabled={busy} onPress={onPress} style={{ flexGrow: 1, flexBasis: 140 }}>
      <View style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.m, borderRadius: radius.inner, borderWidth: 1, borderStyle: 'dashed', borderColor: c.ink }}><Text style={{ fontSize: type.body, fontWeight: '600', color: c.ink }}>{title}</Text></View>
    </Pressy>
  );
}

/** Hands the photos of a request that is already in to the queue: they go behind the person, on any screen. */
export function sendPhotos(token: string, photos: string[]): void {
  for (const uri of photos) uploads.add({ group: `request:${token}`, sender: 'request', args: { token }, file: { uri, name: 'photo.jpg', type: 'image/jpeg', size: 1 }, shrink: false, alone: true });
}

/** What happened after the request went in: its number, then the photos. */
export function Sent({ title, message, number, token, count, children }: { title?: string; message: string; number?: string; token?: string; count: number; children?: ReactNode }) {
  const { c } = useTheme(); useUploads(uploads);
  const jobs = token ? uploads.group(`request:${token}`) : []; const bad = jobs.filter((j) => j.state === 'refused'); const left = jobs.filter((j) => j.state !== 'refused' && j.state !== 'done').length;
  return (
    <Card>
      {title ? <Text accessibilityRole="header" style={{ fontSize: type.h2, fontWeight: '700', color: c.text }}>{title}</Text> : null}
      <P>{message}</P>
      {number ? <P>{`Your request number is ${number}.`}</P> : null}
      {count ? <P>{left ? `Adding your photos, ${left} to go. You can leave this page.` : bad.length ? `${bad.length === 1 ? 'One photo was' : `${bad.length} photos were`} not added. ${bad[0]!.error ?? ''} You can add photos on your request page.` : count === 1 ? 'Your photo is added.' : `Your ${count} photos are added.`}</P> : null}
      {children}
    </Card>
  );
}
