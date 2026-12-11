import { forwardRef, useCallback, useEffect, useRef, useState, type ReactElement } from 'react';
import type { ScrollRef } from './rn-types';
import { ScrollView, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewProps } from 'react-native';
import { Screen as KitScreen } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { registry, ScrollCtx } from './guide-target';

// A scrolling container that takes part in Guide me: it tells the registry where it is scrolled and how tall its content
// is, and the targets inside it name it, so a step whose element is off screen can scroll it into view before the ring
// is drawn (src/guide.tsx). Screens use `Screen` below in place of the kit's; lists pass `guideScroll` as renderScrollComponent.
export const GuideScroll = forwardRef<ScrollRef, ScrollViewProps>(function GuideScroll(props, outer) {
  const [id] = useState(() => registry.newScrollId());
  const inner = useRef<ScrollRef | null>(null);
  const h = useRef<ReturnType<typeof registry.addScroll> | null>(null);
  useEffect(() => { h.current = registry.addScroll(id, inner); return () => { h.current?.remove(); h.current = null; }; }, [id]);
  const set = useCallback((n: ScrollRef | null) => { inner.current = n; if (typeof outer === 'function') outer(n); else if (outer) outer.current = n; }, [outer]);
  return (
    <ScrollCtx.Provider value={id}>
      <ScrollView {...props} ref={set} scrollEventThrottle={props.scrollEventThrottle ?? 16}
        onScroll={(e: NativeSyntheticEvent<NativeScrollEvent>) => { h.current?.set({ y: e.nativeEvent.contentOffset.y }); props.onScroll?.(e); }}
        onContentSizeChange={(w, ht) => { h.current?.set({ content: ht }); props.onContentSizeChange?.(w, ht); }} />
    </ScrollCtx.Provider>
  );
});

/** For a kit list: `<PullActionsList renderScrollComponent={guideScroll} />`. */
export const guideScroll = (p: ScrollViewProps): ReactElement<ScrollViewProps> => <GuideScroll {...p} />;

/** The kit's Screen, with its scrolling part registered for Guide me. Same look: the kit's own page, padding and gap. */
export function Screen({ children, scroll = true, pad = true }: { children: React.ReactNode; scroll?: boolean; pad?: boolean }) {
  if (!scroll) return <KitScreen scroll={false} pad={pad}>{children}</KitScreen>;
  return (
    <KitScreen scroll={false} pad={false}>
      <GuideScroll style={{ flex: 1 }} contentContainerStyle={{ padding: pad ? space.l : 0, gap: space.m }} keyboardShouldPersistTaps="handled">{children}</GuideScroll>
    </KitScreen>
  );
}
