import { useMemo, useRef } from 'react';
import type { FlatList, NativeScrollEvent, NativeSyntheticEvent, ScrollViewProps } from 'react-native';
import { PullActionsList } from '@almash/kit/native-app/PullActions';
import { GuideScroll } from '../guide-scroll';

type Scrolled = NativeSyntheticEvent<NativeScrollEvent>;
type Props<T> = Parameters<typeof PullActionsList<T>>[0] & { ref?: React.Ref<FlatList<T>> };
/** Every pull-down list of the app: the kit's list on the app's own scroller. A pull counts only when the finger came down
 *  with the list at its top, never at the end of scrolling back up, and it runs what the page would do now, not what it
 *  would have done when it opened. (Kit 0.52.1 does both itself; this file goes when the app takes it.) */
export function PullList<T>(props: Props<T>) {
  const now = useRef(props); now.current = props;
  const at = useRef(0); const fromTop = useRef(true); const last = useRef<Scrolled | null>(null);
  const steady = useMemo(() => ({
    onRefresh: () => now.current.onRefresh(),
    onAction: (id: string) => now.current.onAction(id),
    onSearch: () => now.current.onSearch?.(),
    renderScrollComponent: (p: ScrollViewProps) => <GuideScroll {...p}
      onTouchStart={(e) => { fromTop.current = at.current <= 0; if (fromTop.current && last.current) p.onScroll?.(last.current); p.onTouchStart?.(e); }}
      onScroll={(e: Scrolled) => {
        const y = e.nativeEvent.contentOffset.y; at.current = y; last.current = e;
        // a scroll that began lower down never reads as "at the top", so it cannot turn into a pull
        p.onScroll?.(y <= 0 && !fromTop.current ? ({ nativeEvent: { ...e.nativeEvent, contentOffset: { ...e.nativeEvent.contentOffset, y: 1 } }, timeStamp: e.timeStamp } as Scrolled) : e);
      }} />
  }), []);
  return <PullActionsList<T> {...props} {...steady} />;
}
