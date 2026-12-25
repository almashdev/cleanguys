import { useEffect, useSyncExternalStore } from 'react';
import { Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Pressy } from '@almash/kit/native-app/ui';
import { HIT, radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import { Icon } from './ui/icons';

// The ways into Guide me and the live chat sit in the bar at the top of every screen, so they never lie over the words of
// a page. The guide (src/guide.tsx) and the chat (src/chat.tsx) say when there is something to open and what a press does.
type State = { has: boolean; on: boolean; chat: string | null; unread: number };
let now: State = { has: false, on: false, chat: null, unread: 0 }; let press = () => {}; let pressChat = () => {}; const heard = new Set<() => void>();
const say = (next: Partial<State>) => {
  if ((Object.keys(next) as Array<keyof State>).some((k) => next[k] !== now[k])) { now = { ...now, ...next }; heard.forEach((f) => f()); }
};
export function offerGuide(next: { has: boolean; on: boolean }, onPress: () => void) { press = onPress; say(next); }
/** `label` null: this screen has no chat. */
export function offerChat(label: string | null, unread: number, onPress: () => void) { pressChat = onPress; say({ chat: label, unread }); }
const listen = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };
const useBar = () => useSyncExternalStore(listen, () => now, () => now);

export function GuideButton({ words = false }: { /** Room for the words beside the sign. */ words?: boolean }) {
  const { c } = useTheme(); const s = useBar();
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

export function ChatButton({ words = false }: { words?: boolean }) {
  const { c } = useTheme(); const s = useBar();
  if (!s.chat) return null;
  return (
    <Pressy label={s.unread ? `${s.chat}, ${s.unread} new` : s.chat} onPress={() => pressChat()}>
      <View style={{ minWidth: HIT, height: HIT, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s, paddingHorizontal: words ? space.m : 0 }}>
        <View>
          <Icon name="chat" size={22} color={c.ink} />
          {s.unread > 0 ? <View style={{ position: 'absolute', top: -7, right: -9, minWidth: 20, height: 20, borderRadius: 10, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><Text maxFontSizeMultiplier={1.2} style={{ color: c.onInk, fontSize: type.small, fontWeight: '700' }}>{s.unread}</Text></View> : null}
        </View>
        {words ? <Text style={{ color: c.ink, fontSize: type.body, fontWeight: '600' }}>Chat</Text> : null}
      </View>
    </Pressy>
  );
}

/** What stands at the right of a page's bar. With nothing to show the bar gets no item at all: iOS draws an empty round
 *  button around an item with nothing in it. */
export function PageBar() {
  const nav = useNavigation(); const s = useBar(); const chat = s.chat !== null;
  useEffect(() => {
    nav.setOptions({ headerRight: s.has || chat ? () => <View style={{ flexDirection: 'row', alignItems: 'center' }}>{chat ? <ChatButton words={!s.has} /> : null}<GuideButton words={!chat} /></View> : undefined });
  }, [nav, s.has, chat]);
  return null;
}
