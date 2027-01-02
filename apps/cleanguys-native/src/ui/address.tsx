import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Field, P, Pressy } from '@almash/kit/native-app/ui';
import { radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import type { AddressItem } from '../api/client';
import { cl } from '../screens/client/parts';

/** A street address field that suggests addresses after the number and a few letters of the street (the website's AddressInput). A tap fills the
 *  address, the city and the postal code; typing by hand always works. */
export function AddressField({ label, value, onChange, onPick, placeholder }: { label: string; value: string; onChange: (v: string) => void; onPick: (a: AddressItem) => void; placeholder?: string }) {
  const { c } = useTheme(); const [items, setItems] = useState<AddressItem[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined), turn = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  const typed = (v: string) => {
    onChange(v); clearTimeout(timer.current); const n = ++turn.current;
    if (!/^\s*\d+\S*\s+\p{L}/u.test(v)) { setItems([]); return; }
    timer.current = setTimeout(async () => { const r = await cl.address(v.trim()); if (n === turn.current) setItems(r.ok ? r.data.items : []); }, 300);
  };
  const pick = (a: AddressItem) => { turn.current++; clearTimeout(timer.current); setItems([]); onPick(a); };
  return (
    <View style={{ gap: space.xs }}>
      <Field label={label} value={value} onChangeText={typed} maxLength={200} autoComplete="street-address" textContentType="streetAddressLine1" placeholder={placeholder} />
      {items.length ? <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: radius.inner, backgroundColor: c.card, overflow: 'hidden' }}>
        {items.map((a) => <Pressy key={`${a.line}|${a.city}`} label={`Use ${[a.line, a.city, a.postal].filter(Boolean).join(', ')}`} onPress={() => pick(a)}>
          <View style={{ minHeight: 48, justifyContent: 'center', paddingHorizontal: space.m, paddingVertical: space.s, borderBottomWidth: 1, borderColor: c.line }}>
            <Text style={{ fontSize: type.body, color: c.text, fontWeight: '600' }}>{a.line}</Text><Text style={{ fontSize: type.small, color: c.text2 }}>{[a.city, a.postal].filter(Boolean).join(', ')}</Text>
          </View></Pressy>)}
        <View style={{ paddingHorizontal: space.m, paddingVertical: space.xs }}><P quiet>Statistics Canada, Open Government Licence</P></View>
      </View> : null}
    </View>
  );
}
