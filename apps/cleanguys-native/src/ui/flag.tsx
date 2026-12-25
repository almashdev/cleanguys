import type { ReactNode } from 'react';
import { Linking, Text, View } from 'react-native';
import { Pressy } from '@almash/kit/native-app/ui';
import { HIT, radius, space, type, useTheme } from '@almash/kit/native-app/theme';

/** Something to know before going on: a title over its words, marked at the side. */
export function Flag({ title, children }: { title: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.xs, padding: space.m, borderRadius: radius.inner, borderWidth: 1, borderLeftWidth: 4, borderColor: c.warn, backgroundColor: c.card }}>
      <Text style={{ fontSize: type.body, fontWeight: '700', color: c.warn }}>{title}</Text>
      {children}
    </View>
  );
}
/** A reason from the forecast at the start of a sentence: "Wind up to 60 km/h". */
export const upper = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
/** The line the forecast's licence asks for, shown wherever the forecast is. */
export function WeatherSource() {
  const { c } = useTheme();
  return (
    <Pressy role="link" label="Forecast licence of Environment and Climate Change Canada" onPress={() => Linking.openURL('https://eccc-msc.github.io/open-data/licence/readme_en')}>
      <View style={{ minHeight: HIT, justifyContent: 'center' }}><Text style={{ fontSize: type.small, color: c.text2 }}>Contains information licenced under the <Text style={{ textDecorationLine: 'underline' }}>Data Server End-use Licence</Text> of Environment and Climate Change Canada.</Text></View>
    </Pressy>
  );
}
