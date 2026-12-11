import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, PanResponder, Text, View, type LayoutChangeEvent } from 'react-native';
import type { ViewRef } from '../../rn-types';
import { HIT, radius, space, type, useTheme } from '@almash/kit/native-app/theme';

// The home hero's before and after (the site's WashReveal): one photo, grimy on the left of the handle and clean on the
// right. It washes itself clean once, then the person drags the handle (or uses the screen reader's adjust action).
// Only transforms move, so it runs on the native thread; with reduced motion there is no sweep and it opens at the middle.
const START = 1;
const REST = 0.52;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

export function WashReveal({ src, alt, hint, label }: { src: string; alt: string; hint: string; label: string }) {
  const { c, reduce } = useTheme();
  const [w, setW] = useState(0);
  const pos = useRef(new Animated.Value(reduce ? REST : START)).current;
  const at = useRef(reduce ? REST : START);
  const [now, setNow] = useState(reduce ? REST : START);
  const width = useRef(0); const left = useRef(0); const box = useRef<ViewRef>(null);
  const sweep = useRef<Animated.CompositeAnimation | null>(null);
  const set = (p: number) => { at.current = clamp(p); pos.setValue(at.current); };

  useEffect(() => {
    if (reduce || w === 0) return;
    const a = Animated.timing(pos, { toValue: REST, duration: 2300, delay: 650, easing: Easing.out(Easing.cubic), useNativeDriver: true });
    sweep.current = a;
    a.start(({ finished }) => { if (finished) { at.current = REST; setNow(REST); } });
    return () => a.stop();
  }, [reduce, w, pos]);

  const pan = useMemo(() => PanResponder.create({
    // a sideways drag moves the handle; a vertical one scrolls the page (the site's touch-action: pan-y)
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 4 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (_e, g) => { sweep.current?.stop(); box.current?.measureInWindow((x) => { left.current = x; if (width.current) set((g.moveX - x) / width.current); }); },
    onPanResponderMove: (_e, g) => { if (width.current) set((g.moveX - left.current) / width.current); },
    onPanResponderRelease: () => setNow(at.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [pos]);

  const x = pos.interpolate({ inputRange: [0, 1], outputRange: [0, w || 1] });
  const back = pos.interpolate({ inputRange: [0, 1], outputRange: [0, -(w || 1)] });
  const knob = pos.interpolate({ inputRange: [0, 1], outputRange: [-HIT / 2, (w || 1) - HIT / 2] });
  const pct = Math.round((1 - now) * 100);
  const step = (d: number) => { sweep.current?.stop(); set(at.current + d); setNow(at.current); };
  return (
    <View style={{ gap: space.s }}>
      <View
        ref={box}
        {...pan.panHandlers}
        onLayout={(e: LayoutChangeEvent) => { width.current = e.nativeEvent.layout.width; setW(e.nativeEvent.layout.width); }}
        accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: pct, text: `${pct} percent clean` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => step(e.nativeEvent.actionName === 'increment' ? -0.1 : 0.1)}
        style={{ aspectRatio: 5 / 4, borderRadius: radius.outer, overflow: 'hidden', backgroundColor: c.surface }}
      >
        <Image source={{ uri: src }} accessibilityLabel={alt} resizeMode="cover" style={{ position: 'absolute', width: '100%', height: '100%' }} />
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: c.text, opacity: 0.42 }} />
        {w > 0 ? (
          <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: w, overflow: 'hidden', transform: [{ translateX: x }] }}>
            <Animated.Image source={{ uri: src }} resizeMode="cover" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: w, transform: [{ translateX: back }] }} />
          </Animated.View>
        ) : null}
        <Text style={{ position: 'absolute', top: space.m, left: space.m, color: c.onInk, backgroundColor: c.text, opacity: 0.85, fontSize: type.small, fontWeight: '700', paddingHorizontal: space.s, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' }}>Before</Text>
        <Text style={{ position: 'absolute', top: space.m, right: space.m, color: c.onInk, backgroundColor: c.ink, fontSize: type.small, fontWeight: '700', paddingHorizontal: space.s, paddingVertical: 2, borderRadius: 999, overflow: 'hidden' }}>After</Text>
        {w > 0 ? (
          <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, width: HIT, alignItems: 'center', justifyContent: 'center', transform: [{ translateX: knob }] }}>
            <View style={{ position: 'absolute', top: 0, bottom: 0, width: 3, backgroundColor: c.card }} />
            <View style={{ width: HIT, height: HIT, borderRadius: HIT / 2, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: c.ink, fontSize: type.h2, fontWeight: '700' }}>{'<>'}</Text>
            </View>
          </Animated.View>
        ) : null}
      </View>
      <Text style={{ textAlign: 'center', color: c.ink, fontSize: type.small, fontWeight: '600' }}>{hint}</Text>
    </View>
  );
}
