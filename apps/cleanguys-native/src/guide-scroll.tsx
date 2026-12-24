import { createContext, forwardRef, useCallback, useContext, useEffect, useRef, useState, type ReactElement } from 'react';
import type { ScrollRef } from './rn-types';
import { RefreshControl, ScrollView, StyleSheet, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewProps } from 'react-native';
import { Screen as KitScreen } from '@almash/kit/native-app/ui';
import { HIT, space, useTheme } from '@almash/kit/native-app/theme';
import { registry, ScrollCtx } from './guide-target';

// Every scrolling page and list of the app goes through here, so three things hold everywhere: it takes part in Guide me (it
// tells the registry where it is scrolled and how tall its content is, and the targets inside it name it, so a step whose
// element is off screen can scroll it into view), the keyboard never hides the field being typed in, and the last line can
// be scrolled clear of the floating Chat and Guide me buttons. Screens use `Screen` below; lists pass `guideScroll`.
const CLEAR = HIT + space.xl + space.l;
export const GuideScroll = forwardRef<ScrollRef, ScrollViewProps>(function GuideScroll(props, outer) {
  const [id] = useState(() => registry.newScrollId());
  const inner = useRef<ScrollRef | null>(null);
  const h = useRef<ReturnType<typeof registry.addScroll> | null>(null);
  useEffect(() => { h.current = registry.addScroll(id, inner); return () => { h.current?.remove(); h.current = null; }; }, [id]);
  const set = useCallback((n: ScrollRef | null) => { inner.current = n; if (typeof outer === 'function') outer(n); else if (outer) outer.current = n; }, [outer]);
  const pad = Number(StyleSheet.flatten(props.contentContainerStyle)?.padding ?? 0);
  return (
    <ScrollCtx.Provider value={id}>
      <ScrollView automaticallyAdjustKeyboardInsets keyboardDismissMode="interactive" {...props} ref={set} contentContainerStyle={[props.contentContainerStyle, { paddingBottom: pad + CLEAR }]} scrollEventThrottle={props.scrollEventThrottle ?? 16}
        onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => { h.current?.set({ y: e.nativeEvent.contentOffset.y }); props.onScroll?.(e); }}
        onContentSizeChange={(w, ht) => { h.current?.set({ content: ht }); props.onContentSizeChange?.(w, ht); }} />
    </ScrollCtx.Provider>
  );
});

/** For a kit list: `<PullActionsList renderScrollComponent={guideScroll} />`. */
export const guideScroll = (p: ScrollViewProps): ReactElement<ScrollViewProps> => <GuideScroll {...p} />;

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
