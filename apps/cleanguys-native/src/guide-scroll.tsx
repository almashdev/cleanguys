import { createContext, forwardRef, useCallback, useContext, useEffect, useRef, useState, type RefObject } from 'react';
import type { ScrollRef, ViewRef } from './rn-types';
import { RefreshControl, ScrollView, StyleSheet, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewProps } from 'react-native';
import { Screen as KitScreen } from '@almash/kit/native-app/ui';
import { HIT, space, useTheme } from '@almash/kit/native-app/theme';
import { registry, ScrollCtx } from './guide-target';
import { READ } from './ui/shape';

// Every scrolling page and list of the app goes through here, so three things hold everywhere: it takes part in Guide me (it
// tells the registry where it is scrolled and how tall its content is, and the targets inside it name it, so a step whose
// element is off screen can scroll it into view), the keyboard never hides the field being typed in, and the last line can
// be scrolled clear of the floating Chat and Guide me buttons. Screens use `Screen` below; lists use
// ui/pull-list. On a wide window the content keeps a width that is easy to read, in the middle.
const CLEAR = HIT + space.xl + space.l;
const READING = { width: '100%', maxWidth: READ, alignSelf: 'center' } as const;
export const GuideScroll = forwardRef<ScrollRef, ScrollViewProps>(function GuideScroll(props, outer) {
  const [id] = useState(() => registry.newScrollId());
  const inner = useRef<ScrollRef | null>(null);
  const h = useRef<ReturnType<typeof registry.addScroll> | null>(null);
  useEffect(() => { h.current = registry.addScroll(id, inner); return () => { h.current?.remove(); h.current = null; }; }, [id]);
  const set = useCallback((n: ScrollRef | null) => { inner.current = n; if (typeof outer === 'function') outer(n); else if (outer) outer.current = n; }, [outer]);
  const pad = Number(StyleSheet.flatten(props.contentContainerStyle)?.padding ?? 0);
  return (
    <ScrollCtx.Provider value={id}>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive" {...props} ref={set} contentContainerStyle={[READING, props.contentContainerStyle, { paddingBottom: pad + CLEAR }]} scrollEventThrottle={props.scrollEventThrottle ?? 16}
        onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => { h.current?.set({ y: e.nativeEvent.contentOffset.y }); props.onScroll?.(e); }}
        onContentSizeChange={(w, ht) => { h.current?.set({ content: ht }); props.onContentSizeChange?.(w, ht); }} />
    </ScrollCtx.Provider>
  );
});

/** Brings the top of a part of a page to the top of its scroller: the next step of a form starts at its heading. */
export function useToTop(part: RefObject<ViewRef | null>) {
  const id = useContext(ScrollCtx);
  return useCallback(() => {
    const sc = registry.scrollOf(id); const host = (sc?.handle as { current: (ViewRef & ScrollRef) | null } | undefined)?.current;
    if (!sc || !host || !part.current) return;
    part.current.measureInWindow((_x, y) => host.measureInWindow((_hx, top) => host.scrollTo({ y: Math.max(0, sc.y + y - top - space.m), animated: false })));
  }, [id, part]);
}

/** What a pull down does on the pages inside: the read that filled them (each portal's loader sets it). */
export const Refresh = createContext<(() => unknown) | null>(null);

/** The kit's Screen, with its scrolling part registered for Guide me and a pull down that reads the page again. */
export function Screen({ children, scroll = true, pad = true, onRefresh }: { children: React.ReactNode; scroll?: boolean; pad?: boolean; onRefresh?: () => unknown }) {
  const { c } = useTheme(); const above = useContext(Refresh); const read = onRefresh ?? above; const [busy, setBusy] = useState(false);
  if (!scroll) return <KitScreen scroll={false} pad={pad}>{children}</KitScreen>;
  const pull = read ? <RefreshControl refreshing={busy} tintColor={c.ink} colors={[c.ink]} onRefresh={async () => { setBusy(true); try { await read(); } finally { setBusy(false); } }} /> : undefined;
  return (
    <KitScreen scroll={false} pad={false}>
      <GuideScroll style={{ flex: 1 }} contentContainerStyle={{ padding: pad ? space.l : 0, gap: space.m }} keyboardShouldPersistTaps="handled" refreshControl={pull}>{children}</GuideScroll>
    </KitScreen>
  );
}
