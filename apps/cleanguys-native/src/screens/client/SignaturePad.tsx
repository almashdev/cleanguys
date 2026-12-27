import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, View, type LayoutChangeEvent } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { holdPage, noSwipeBack } from '@almash/kit/native-app/hold-page';
import { Button, P } from '@almash/kit/native-app/ui';
import { radius, space, useTheme } from '@almash/kit/native-app/theme';
import type { ViewRef } from '../../rn-types';

export type Strokes = Array<Array<[number, number]>>;
const W = 1000; const H = 400; // the saved signature is on a 1000 by 400 sheet, whatever the phone's size

/** Draw a signature with a finger. Strokes are kept as points on a 1000 by 400 sheet; the parent saves them with the signature.
 *  A letter typed in the name below does not draw the signature again. */
export const SignaturePad = memo(function SignaturePad({ strokes, onChange }: { strokes: Strokes; onChange: (s: Strokes) => void }) {
  const { c } = useTheme();
  const [size, setSize] = useState({ w: 300, h: 120 });
  // while the finger draws, a screen drawn late with older strokes takes no points away
  const drawing = useRef(false); const live = useRef<Strokes>(strokes); if (!drawing.current) live.current = strokes;
  // the finger reads the size from here, set the moment the box is laid out: a busy phone draws the next screen later, and the first
  // point of a stroke was then placed on a box of the wrong size
  const sz = useRef(size);
  // the page stands still under the finger, and a sideways stroke does not go back a page (almash REQ-135)
  const box = useRef<ViewRef>(null); const letGo = useRef<() => void>(() => undefined); const nav = useNavigation();
  useEffect(() => () => letGo.current(), []);
  useEffect(() => noSwipeBack(nav), [nav]);
  const pt = (x: number, y: number): [number, number] => [Math.min(W, Math.max(0, Math.round((x / sz.current.w) * W * 10) / 10)), Math.min(H, Math.max(0, Math.round((y / sz.current.h) * H * 10) / 10))];
  const up = () => { drawing.current = false; letGo.current(); };
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true, onMoveShouldSetPanResponder: () => true, onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => { drawing.current = true; letGo.current = holdPage(box.current); if (live.current.length < 40) { live.current = [...live.current, [pt(e.nativeEvent.locationX, e.nativeEvent.locationY)]]; onChange(live.current); } },
    onPanResponderMove: (e) => {
      const last = live.current[live.current.length - 1]; if (!last || last.length >= 400) return;
      live.current = [...live.current.slice(0, -1), [...last, pt(e.nativeEvent.locationX, e.nativeEvent.locationY)]]; onChange(live.current);
    },
    onPanResponderRelease: up, onPanResponderTerminate: up
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);
  const px = (p: [number, number]) => ({ x: (p[0] / W) * size.w, y: (p[1] / H) * size.h });
  const segs = strokes.flatMap((s, si) => s.slice(1).map((p, i) => ({ k: `${si}-${i}`, a: px(s[i]!), b: px(p) })));
  return (
    <View style={{ gap: space.s }}>
      <View ref={box} accessibilityLabel="Signature area. Draw your signature with your finger." onLayout={(e: LayoutChangeEvent) => { sz.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height }; setSize(sz.current); }} {...pan.panHandlers}
        style={{ height: 160, borderRadius: radius.inner, borderWidth: 1, borderColor: c.line, backgroundColor: c.card, overflow: 'hidden' }}>
        {segs.map(({ k, a, b }) => {
          const len = Math.hypot(b.x - a.x, b.y - a.y);
          return <View key={k} pointerEvents="none" style={{ position: 'absolute', left: (a.x + b.x) / 2 - len / 2, top: (a.y + b.y) / 2 - 1.5, width: len + 1, height: 3, borderRadius: 1.5, backgroundColor: c.text, transform: [{ rotate: `${Math.atan2(b.y - a.y, b.x - a.x)}rad` }] }} />;
        })}
        {strokes.length === 0 ? <View pointerEvents="none" style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}><P quiet>Sign here</P></View> : null}
      </View>
      <Button kind="quiet" title="Clear the signature" onPress={() => onChange([])} disabled={strokes.length === 0} />
    </View>
  );
});
