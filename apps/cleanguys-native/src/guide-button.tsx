import { useSyncExternalStore } from 'react';
import { Text, View } from 'react-native';
import { Pressy } from '@almash/kit/native-app/ui';
import { HIT, radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import { Icon } from './ui/icons';

// The way into Guide me sits in the bar at the top of every screen, so it never lies over the words of a page. The guide
// itself (src/guide.tsx) says when there is something to be walked through and what a press does.
type State = { has: boolean; on: boolean };
let now: State = { has: false, on: false }; let press = () => {}; const heard = new Set<() => void>();
export function offerGuide(next: State, onPress: () => void) {
  press = onPress;
  if (next.has !== now.has || next.on !== now.on) { now = next; heard.forEach((f) => f()); }
}
const listen = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };

export function GuideButton({ words = false }: { /** Room for the words beside the sign. */ words?: boolean }) {
  const { c } = useTheme(); const s = useSyncExternalStore(listen, () => now, () => now);
  if (!s.has) return null;
  return (
    <Pressy label="Guide me" onPress={() => press()}>
      <View style={{ minWidth: HIT, height: HIT, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s, paddingHorizontal: words ? space.m : 0, borderRadius: radius.outer, backgroundColor: s.on ? c.accent : 'transparent' }}>
        <Icon name="help" size={22} color={s.on ? c.ink : c.text} />
        {words ? <Text style={{ color: s.on ? c.ink : c.text, fontSize: type.body, fontWeight: '600' }}>Guide me</Text> : null}
      </View>
    </Pressy>
  );
}
