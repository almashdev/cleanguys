import { useContext, useEffect, useRef, useState, type ReactElement, type Ref } from 'react';
import { StyleSheet, View, type FlatList, type ScrollViewProps } from 'react-native';
import { PullActionsList } from '@almash/kit/native-app/PullActions';
import { BarTop, useBarScroll } from '@almash/kit/src/native-app/rn/bar-head.ts';
import { CLEAR, GuideScroll, READING } from '../guide-scroll';
import { registry, ScrollCtx } from '../guide-target';

type Kit<T> = Parameters<typeof PullActionsList<T>>[0];
type Props<T> = Omit<Kit<T>, 'listRef' | 'ListHeaderComponent' | 'ListEmptyComponent'> & { listRef?: { current: FlatList<T> | null }; ListEmptyComponent?: ReactElement };
const scroller = (p: ScrollViewProps) => <GuideScroll {...p} />;
/** Every pull-down list of the app: the kit's list on the app's own scroller. `padding` and `gap` of the container go to the
 *  header and the rows, as the bar's large title above them brings its own edges. */
export function PullList<T>({ contentContainerStyle, header, renderItem, ListEmptyComponent, listRef, ...props }: Props<T>) {
  const flat = StyleSheet.flatten(contentContainerStyle) ?? {}; const pad = Number(flat.padding ?? 0); const gap = Number(flat.gap ?? 0);
  const { head, under } = useBarScroll();
  const own = useRef<FlatList<T> | null>(null); const list = listRef ?? own;
  const id = useUnder(under, list as { current: FlatList<unknown> | null }, head);
  const all: Kit<T> = {
    keyboardShouldPersistTaps: 'handled', ...props, listRef: list as Ref<FlatList<T>>, contentContainerStyle: under ? [READING, { paddingBottom: CLEAR }] : undefined,
    header: header || pad ? <View style={{ paddingHorizontal: pad, paddingTop: pad, paddingBottom: header ? gap : 0 }}>{header}</View> : undefined,
    renderItem: renderItem ? (i) => <View style={{ paddingHorizontal: pad, paddingBottom: gap }}>{renderItem(i)}</View> : renderItem,
    ListEmptyComponent: ListEmptyComponent ? <View style={{ paddingHorizontal: pad }}>{ListEmptyComponent}</View> : undefined,
    ...(under ? { automaticallyAdjustKeyboardInsets: true, keyboardDismissMode: 'interactive', onContentSizeChange: id.size } : { renderScrollComponent: scroller })
  };
  return under ? <ScrollCtx.Provider value={id.at}><PullActionsList<T> {...all} /></ScrollCtx.Provider> : <PullActionsList<T> {...all} />;
}

/** Under the iPhone's bar the kit makes the scroll view itself, so the list tells Guide me where it is scrolled. */
function useUnder(on: boolean, list: { current: FlatList<unknown> | null }, head: { at: number } | null) {
  const [at] = useState(() => registry.newScrollId()); const top = useContext(BarTop); const h = useRef<ReturnType<typeof registry.addScroll> | null>(null);
  useEffect(() => {
    if (!on || !head) return;
    h.current = registry.addScroll(at, { get current() { return list.current?.getNativeScrollRef() ?? null; } }, () => head.at - top); h.current.set({ top });
    return () => { h.current?.remove(); h.current = null; };
  }, [on, at, head, top, list]);
  return { at, size: (_w: number, content: number) => h.current?.set({ content }) };
}
