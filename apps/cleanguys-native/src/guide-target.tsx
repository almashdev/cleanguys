import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import type { ViewRef } from './rn-types';
import { View, type GestureResponderEvent } from 'react-native';
import { GuideRegistry, isTap } from './guide-core';
import { TabShown } from './shown';

// What a screen needs to take part in Guide me, apart from the overlay (src/guide.tsx): the registry of named elements (the
// website's data-guide="..."), <GuidePage> for the page a screen stands for and <GuideTarget> for an element a step points at.
export const registry = new GuideRegistry();
export const Page = createContext<string | null>(null);
/** The scrolling container (src/guide-scroll.tsx) a target is inside, so a step can scroll it into view. */
export const ScrollCtx = createContext<number | null>(null);

/** Marks a screen or a tab as one of the website's pages, so a step that waits for that page knows where the person is. */
export function GuidePage({ path, children }: { path: string; children: ReactNode }) { return <Page.Provider value={path}>{children}</Page.Provider>; }

/** An element a step can point at (the website's data-guide="name"). `value` and `checked` let a step see a filled field. */
export function GuideTarget({ name, page, value, checked, children }: { name: string; page?: string; value?: string; checked?: boolean; children: ReactNode }) {
  const inherited = useContext(Page);
  const scroll = useContext(ScrollCtx);
  const shown = useContext(TabShown); // a tab kept ready behind the open one offers nothing to point at
  const ref = useRef<ViewRef>(null);
  const h = useRef<ReturnType<GuideRegistry['add']> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => { if (!shown) return; h.current = registry.add(name, { page: page ?? inherited, value: value ?? null, checked: checked ?? false, handle: ref, scroll }); return () => { h.current?.remove(); h.current = null; }; }, [name, page, inherited, scroll, shown]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { h.current?.set({ value: value ?? null, checked: checked ?? false }); }, [value, checked]);
  return (
    <View ref={ref} collapsable={false}
      onTouchStart={(e: GestureResponderEvent) => { start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY }; }}
      onTouchEnd={(e: GestureResponderEvent) => { if (start.current && isTap(start.current, { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY })) registry.click(name); start.current = null; }}>
      {children}
    </View>
  );
}

