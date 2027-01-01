import { createContext, forwardRef, useCallback, useContext, useEffect, useRef, useState, type RefObject } from 'react';
import type { ScrollRef, ViewRef } from './rn-types';
import { Animated, RefreshControl, ScrollView, StyleSheet, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewProps } from 'react-native';
import { Screen as KitScreen } from '@almash/kit/native-app/ui';
import { HIT, space, useTheme } from '@almash/kit/native-app/theme';
import { BarTop, ScrollOff, useBarScroll } from '@almash/kit/src/native-app/rn/bar-head.ts';
import { BarTitle, GlideScroll } from '@almash/kit/src/native-app/rn/bar-title.tsx';
import { registry, ScrollCtx } from './guide-target';
import { READ } from './ui/shape';

// Every scrolling page and list of the app goes through here, so three things hold everywhere: it takes part in Guide me (it
// tells the registry where it is scrolled and how tall its content is, and the targets inside it name it, so a step whose
// element is off screen can scroll it into view), the keyboard never hides the field being typed in, and the last line can
// be scrolled clear of what floats at the bottom. Screens use `Screen` below; lists use ui/pull-list. On a wide window the
// content keeps a width that is easy to read, in the middle. The page's own scroller also moves the bar at the top: the large
// title of a tab stands first in it and goes into the bar as it scrolls.
export const CLEAR = HIT + space.xl + space.l;
export const READING = { width: '100%', maxWidth: READ, alignSelf: 'center' } as const;
const STILL = new Animated.Value(0);
export const GuideScroll = forwardRef<ScrollRef, ScrollViewProps>(function GuideScroll({ contentContainerStyle, children, ...props }, outer) {
  const [id] = useState(() => registry.newScrollId());
  const inner = useRef<ScrollRef | null>(null);
  const h = useRef<ReturnType<typeof registry.addScroll> | null>(null);
  // inside a list the kit's list moves the bar itself, and `head` is null here
  const { head, under, onY } = useBarScroll(); const barTop = useContext(BarTop); const top = under ? barTop : 0;
  useEffect(() => { h.current = registry.addScroll(id, inner); return () => { h.current?.remove(); h.current = null; }; }, [id]);
  useEffect(() => { h.current?.set({ top }); }, [id, top]);
  const set = useCallback((n: ScrollRef | null) => { inner.current = n; if (typeof outer === 'function') outer(n); else if (outer) outer.current = n; }, [outer]);
  const own = [contentContainerStyle, { paddingBottom: Number(StyleSheet.flatten(contentContainerStyle)?.padding ?? 0) + CLEAR }];
  const all: ScrollViewProps = {
    automaticallyAdjustKeyboardInsets: true, keyboardDismissMode: 'interactive', keyboardShouldPersistTaps: 'handled', ...props, scrollEventThrottle: props.scrollEventThrottle ?? 16,
    contentContainerStyle: head ? READING : [READING, own],
    children: head ? <><BarTitle /><View style={own}>{children}</View></> : children,
    onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => { const { y } = e.nativeEvent.contentOffset; h.current?.set({ y }); onY(y); props.onScroll?.(e); },
    onContentSizeChange: (w, ht) => { h.current?.set({ content: ht }); props.onContentSizeChange?.(w, ht); }
  };
  return (
    <ScrollCtx.Provider value={id}><ScrollOff.Provider value={true}>
      {under ? <GlideScroll {...({ ref: set } as object)} {...all} contentInsetAdjustmentBehavior="automatic" shift={STILL} /> : <ScrollView {...all} ref={set} />}
    </ScrollOff.Provider></ScrollCtx.Provider>
  );
});

/** Brings the top of a part of a page to the top of its scroller: the next step of a form starts at its heading. */
export function useToTop(part: RefObject<ViewRef | null>) {
  const id = useContext(ScrollCtx);
  return useCallback(() => {
    const sc = registry.scrollOf(id); const host = (sc?.handle as { current: (ViewRef & ScrollRef) | null } | undefined)?.current;
    if (!sc || !host || !part.current) return;
    part.current.measureInWindow((_x, y) => host.measureInWindow((_hx, top) => host.scrollTo({ y: Math.max(-(sc.top ?? 0), sc.y + y - top - (sc.top ?? 0) - space.m), animated: false })));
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
