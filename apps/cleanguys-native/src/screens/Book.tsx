import { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import type { Meta } from '../api';
import { api } from '../session';
import { Button, Card, Field, H1, Note, P, Screen, Skeleton, success } from '@almash/kit/native-app/ui';
import { useTheme } from '@almash/kit/native-app/theme';
import { HIT, space } from '@almash/kit/native-app/theme';

const PROPERTY = [['house', 'House'], ['condo', 'Condo or townhouse'], ['commercial', 'Commercial']] as const;
/** Ask for a quote: the same request as the website form. The team replies with the quote within one business day. */
export function Book({ meta, done }: { meta: Meta | null; done: () => void }) {
  const { c } = useTheme();
  const [f, setF] = useState({ service: '', property_type: 'house', address: '', city: '', postal: '', preferred_date: '', message: '' });
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [ok, setOk] = useState<string | null>(null);
  useEffect(() => { if (meta && !f.service && meta.services[0]) setF((x) => ({ ...x, service: meta.services[0]!.slug })); }, [meta, f.service]);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const missing = [...(f.service ? [] : ['a service']), ...(f.address.trim().length >= 5 ? [] : ['the street address']), ...(f.city.trim().length >= 2 ? [] : ['the city'])];
  async function send() {
    if (missing.length) { setErr(`Add ${missing.join(', ')}.`); return; }
    if (f.preferred_date && !/^\d{4}-\d{2}-\d{2}$/.test(f.preferred_date)) { setErr('Write the day as year-month-day, like 2026-12-04, or leave it empty.'); return; }
    setBusy(true); setErr(null);
    const r = await api.book(f);
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    setOk(r.data.message); success(); done();
  }
  if (!meta) return <Screen><Skeleton lines={4} /></Screen>;
  return (
    <ScrollView keyboardShouldPersistTaps="handled">
      <Screen>
        <H1>Get a quote</H1>
        <P quiet>Tell us what to clean. We send your quote within one business day.</P>
        <Card>
          <Text style={{ fontSize: 13, fontWeight: '600', color: c.text2 }}>Service</Text>
          <View style={{ gap: space.s }}>
            {meta.services.map((s) => (
              <Pressable key={s.slug} accessibilityRole="radio" accessibilityState={{ selected: f.service === s.slug }} onPress={() => set('service')(s.slug)}
                style={{ minHeight: HIT, justifyContent: 'center', paddingHorizontal: space.m, borderRadius: 10, borderWidth: 1, borderColor: f.service === s.slug ? c.ink : c.line, backgroundColor: f.service === s.slug ? c.surface : 'transparent' }}>
                <Text style={{ fontSize: 16, color: c.text }}>{s.name}</Text>
              </Pressable>
            ))}
          </View>
        </Card>
        <Card>
          <Text style={{ fontSize: 13, fontWeight: '600', color: c.text2 }}>Property</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {PROPERTY.map(([k, label]) => (
              <Pressable key={k} accessibilityRole="radio" accessibilityState={{ selected: f.property_type === k }} onPress={() => set('property_type')(k)}
                style={{ minHeight: HIT, justifyContent: 'center', paddingHorizontal: space.m, borderRadius: 10, borderWidth: 1, borderColor: f.property_type === k ? c.ink : c.line, backgroundColor: f.property_type === k ? c.surface : 'transparent' }}>
                <Text style={{ fontSize: 16, color: c.text }}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <Field label="Street address" value={f.address} onChangeText={set('address')} autoComplete="street-address" textContentType="streetAddressLine1" />
          <Field label="City" value={f.city} onChangeText={set('city')} textContentType="addressCity" />
          <Field label="Postal code" value={f.postal} onChangeText={set('postal')} autoCapitalize="characters" textContentType="postalCode" />
          <Field label="Day you would like (optional, 2026-12-04)" value={f.preferred_date} onChangeText={set('preferred_date')} keyboardType="numbers-and-punctuation" />
          <Field label="Anything we should know (optional)" value={f.message} onChangeText={set('message')} multiline />
        </Card>
        {err ? <Note kind="bad">{err}</Note> : null}
        {ok ? <Note kind="ok">{ok}</Note> : null}
        <Button title="Send my request" onPress={send} busy={busy} />
      </Screen>
    </ScrollView>
  );
}
