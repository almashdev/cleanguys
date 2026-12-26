import { useSyncExternalStore } from 'react';
import type { BarItem } from '@almash/kit/native-app/bar';

// The ways into Guide me and the live chat are buttons of the bar at the top of every screen, so they never lie over the words
// of a page. The guide (src/guide.tsx) and the chat (src/chat.tsx) say when there is something to open and what a press does;
// where each button stands is in bar-map.ts.
type State = { has: boolean; on: boolean; chat: string | null; unread: number };
let now: State = { has: false, on: false, chat: null, unread: 0 }; let press = () => {}; let pressChat = () => {}; const heard = new Set<() => void>();
const say = (next: Partial<State>) => {
  if ((Object.keys(next) as Array<keyof State>).some((k) => next[k] !== now[k])) { now = { ...now, ...next }; heard.forEach((f) => f()); }
};
export function offerGuide(next: { has: boolean; on: boolean }, onPress: () => void) { press = onPress; say(next); }
/** `label` null: this screen has no chat. */
export function offerChat(label: string | null, unread: number, onPress: () => void) { pressChat = onPress; say({ chat: label, unread }); }
const listen = (f: () => void) => { heard.add(f); return () => { heard.delete(f); }; };

/** The buttons every screen may have, by their name in the map; null: not there now. */
export function useTopButtons(go: (screen: string) => void): (staff: boolean) => Record<string, BarItem | null> {
  const s = useSyncExternalStore(listen, () => now, () => now);
  return (staff) => ({
    chat: s.chat ? { label: s.chat, icon: 'chat', sf: 'message', badge: s.unread || undefined, onPress: () => pressChat() } : null,
    help: s.has ? { label: 'Guide me', on: s.on, onPress: () => press() } : null,
    search: { label: 'Search', onPress: () => go(staff ? 'StaffSearch' : 'Search') },
    alerts: staff ? { label: 'Alerts', onPress: () => go('StaffAlerts') } : { label: 'Updates', onPress: () => go('ClientUpdates') },
    settings: { label: 'Settings', icon: 'settings', sf: 'gearshape', onPress: () => go('Settings') }
  });
}
