import { useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { ViewRef } from './rn-types';
import { Animated, Easing, Pressable, ScrollView, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NavigationContainerRefContext } from '@react-navigation/native';
import { back as goBack, canNext, currentStep, flowsFor, next as goNext, onPage, pageFirst, place, progress, routeMatches, skip as goSkip, startFor, startRun, sync, type Box, type Flow, type Run, type Step } from '@almash/kit/guide-me';
import { Button, P, Pressy } from '@almash/kit/native-app/ui';
import { HIT, motion, radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import { offerGuide } from './top-bar';
import { pathFor, probeOf, scrollOffset } from './guide-core';
import { registry } from './guide-target';
import { extrasApi, type GuideState } from './api/extras';
import { matchLink } from './links';
import { allLinks, allScreens } from './slices';
import { api } from './session';

// Guide me in the app (the website's kit guide-me, the same step files and words): a "Guide me" button in the top bar, a menu of the
// workflows this person may run (this page's first), a ring around the element a step points at and a small card with
// Back, Skip and Next. The coach never takes a tap: the ring ignores touches, and a step moves on by itself when its
// condition turns true. Elements carry their guide name through <GuideTarget name="...">, the app's data-guide.
const x = extrasApi(api.call);
type As = 'client' | 'staff';
const PORTAL: Record<As, string> = { staff: 'staff', client: 'account' };
const BASE = '';
/** The height of the bar at the top of every screen; the menu opens under it. */
const BAR = 60;
type View_ = { flow: Flow; run: Run; as: As } | null;
type Ui = { key: string; here: boolean; nextOk: boolean; ring: Box | null };

const measure = (name: string): Promise<Box | null> => new Promise((resolve) => {
  const ref = registry.first(name)?.handle as { current: ViewRef | null } | null | undefined;
  if (!ref?.current) return resolve(null);
  ref.current.measureInWindow((px, py, w, h) => resolve(w > 0 && h > 0 ? { x: px - 4, y: py - 4, w: w + 8, h: h + 8 } : null));
});

/** Scroll the container a step's element sits in until the element is in view (once; the person's own scrolling is left alone). */
async function reveal(name: string, animated: boolean): Promise<boolean> {
  const it = registry.first(name); const sc = registry.scrollOf(it?.scroll ?? null);
  const box = await measure(name);
  const host = sc?.handle as { current: (ViewRef & { scrollTo?: (o: { y: number; animated: boolean }) => void }) | null } | undefined;
  if (!sc || !box || !host?.current) return false;
  const view = await new Promise<{ y: number; h: number } | null>((resolve) => host.current!.measureInWindow((_x, y, _w, h) => resolve(h > 0 ? { y, h } : null)));
  const to = view ? scrollOffset({ target: { y: box.y, h: box.h }, view, offset: sc.y, content: sc.content, top: sc.top }) : null;
  if (to === null) return true;
  host.current.scrollTo?.({ y: to, animated });
  await new Promise((r) => setTimeout(r, animated ? 350 : 60));
  return true;
}

export function GuideOverlay({ roles, fns, bottom, left }: { roles: string[]; fns: string[]; bottom: number; /** Where the free part of the window begins. */ left: number }) {
  const { c, reduce } = useTheme();
  const nav = useContext(NavigationContainerRefContext);
  const win = useWindowDimensions(); const e = useSafeAreaInsets();
  const w = Math.min(352, win.width - left - e.right - 2 * space.l);
  const ways = useMemo<As[]>(() => [...(roles.includes('staff') ? ['staff' as const] : []), ...(roles.includes('client') ? ['client' as const] : [])], [roles]);
  const waysKey = ways.join(',');
  const [flows, setFlows] = useState<Flow[]>([]);
  const [on, setOn] = useState(false);
  const [menu, setMenu] = useState(false);
  const [view, setView] = useState<View_>(null);
  const [done, setDone] = useState<string | null>(null);
  const [offered, setOffered] = useState<string[]>([]);
  const [path, setPath] = useState('/');
  const [ui, setUi] = useState<Ui | null>(null);
  const [cardH, setCardH] = useState(170);
  const viewRef = useRef<View_>(null); viewRef.current = view;
  const revealed = useRef('');
  const version = useSyncExternalStore(registry.subscribe, () => registry.version, () => 0);

  const admin = fns.includes('admin');
  const mine = useMemo(() => [
    ...(ways.includes('staff') ? flowsFor(flows, { admin, functions: fns }) : []),
    ...(ways.includes('client') ? flowsFor(flows, { admin: false, functions: [], people: 'client' }) : [])
  ].filter((f, i, a) => a.findIndex((g) => g.id === f.id) === i), [flows, ways, admin, fns]);
  const asOf = useCallback((f: Flow): As => (f.who.includes('client') && ways.includes('client') ? 'client' : 'staff'), [ways]);

  // the website's route of what is on screen
  useEffect(() => {
    if (!nav) return;
    const read = () => setPath(pathFor(nav.getCurrentRoute() as never, allLinks, registry.homePage()));
    read();
    return nav.addListener('state', read);
  }, [nav, version]);

  // the step files and the settings of each way this person is signed in, and the run to resume
  useEffect(() => {
    let live = true;
    setView(null); setFlows([]); setOn(false);
    (async () => {
      for (const as of ways) {
        const r = await x.guideState(as).catch(() => null);
        if (!live || !r?.ok) continue;
        const d: GuideState = r.data;
        setFlows((cur) => (cur.length ? cur : d.flows ?? []));
        if (d.on) setOn(true);
        const f = d.run ? (d.flows ?? []).find((y) => y.id === d.run!.flow) : undefined;
        if (d.run && f && !viewRef.current) {
          const run = startRun(f, PORTAL[as], BASE, Date.parse(d.run.started_at) || Date.now());
          setView({ flow: f, run: { ...run, id: d.run.id, index: Math.min(d.run.index, run.steps.length - 1), skipped: d.run.skipped ?? [] }, as });
        }
      }
    })();
    return () => { live = false; };
  }, [waysKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const post = useCallback((as: As, body: Record<string, unknown>) => x.guideDo(as, body).then((r) => (r.ok ? r.data : null)).catch(() => null), []);
  const finish = useCallback((status: 'completed' | 'exited') => {
    const v = viewRef.current; if (!v) return;
    void post(v.as, { op: 'end', run: v.run.id, status, index: v.run.index, step: v.run.steps[v.run.index] ?? null, skipped: v.run.skipped });
    if (status === 'completed') setDone(v.flow.title);
    setView(null); setUi(null);
  }, [post]);

  const goTo = useCallback((href: string) => {
    const m = matchLink(href, allLinks);
    if (m && allScreens[m.screen] && nav) (nav as unknown as { navigate: (n: string, p: object) => void }).navigate('Page', m);
  }, [nav]);

  const start = useCallback((id: string) => {
    const f = mine.find((y) => y.id === id); if (!f) return;
    const as = asOf(f);
    registry.clicks.clear();
    const o = sync(f, startRun(f, PORTAL[as], BASE, Date.now()), probeOf(registry, path));
    setMenu(false); setDone(null);
    setView({ flow: f, run: o.run, as });
    void post(as, { op: 'start', flow: f.id, portal: PORTAL[as], total: o.run.steps.length, step: o.run.steps[o.run.index] ?? null }).then((d) => {
      const v = viewRef.current;
      if (d?.id && v && v.run.startedAt === o.run.startedAt) setView({ ...v, run: { ...v.run, id: d.id } });
    });
    const s = currentStep(f, o.run);
    const here = startFor(f, PORTAL[as], BASE);
    if (s && !onPage(s, probeOf(registry, path), BASE) && !routeMatches(here.split('?')[0]!, path, '', BASE)) goTo(here);
  }, [mine, asOf, path, post, goTo]);

  // every change of the screen: the engine looks again, then the ring finds its element
  const look = useCallback(async () => {
    const v = viewRef.current; if (!v) { setUi(null); return; }
    const pr = probeOf(registry, path);
    const o = sync(v.flow, v.run, pr);
    if (o.kind === 'completed') { finish('completed'); return; }
    if (o.run.index !== v.run.index) {
      registry.clicks.clear(); setView({ ...v, run: o.run });
      void post(v.as, { op: 'step', run: o.run.id, index: o.run.index, step: o.run.steps[o.run.index] ?? null, skipped: o.run.skipped });
    } else if (o.run !== v.run) setView({ ...v, run: o.run });
    const s = currentStep(v.flow, o.run); if (!s) return;
    const here = onPage(s, pr, BASE);
    const stepKey = `${v.flow.id}:${o.run.index}`;
    if (here && s.target && registry.has(s.target) && revealed.current !== stepKey && await reveal(s.target, !reduce)) revealed.current = stepKey;
    const ring = here && s.target && registry.has(s.target) ? await measure(s.target) : null;
    const next: Ui = { key: stepKey, here, nextOk: canNext(s, pr, BASE), ring };
    setUi((old) => (old && old.key === next.key && old.here === next.here && old.nextOk === next.nextOk && JSON.stringify(old.ring) === JSON.stringify(next.ring) ? old : next));
  }, [path, finish, post, reduce]);
  useEffect(() => { if (!view) return; void look(); const t = setInterval(() => { void look(); }, 800); return () => clearInterval(t); }, [view, look, version, path]);

  // the done note goes by itself
  useEffect(() => { if (!done) return; const t = setTimeout(() => setDone(null), 6000); return () => clearTimeout(t); }, [done]);

  const act = (what: 'next' | 'back' | 'skip') => {
    const v = viewRef.current; if (!v) return;
    const pr = probeOf(registry, path);
    registry.clicks.clear();
    if (what === 'back') { setView({ ...v, run: goBack(v.flow, v.run, pr) }); return; }
    const o = what === 'next' ? goNext(v.flow, v.run, pr) : goSkip(v.flow, v.run, pr);
    if (o.kind === 'completed') { setView({ ...v, run: o.run }); finish('completed'); return; }
    setView({ ...v, run: o.run });
    void post(v.as, { op: 'step', run: o.run.id, index: o.run.index, step: o.run.steps[o.run.index] ?? null, skipped: o.run.skipped });
  };
  const keepOn = (b: boolean) => { setOn(b); for (const as of ways) void post(as, { op: 'pref', on: b }); };

  const offer = useMemo(() => (!on || view || !path ? null : mine.find((f) => !offered.includes(f.id) && routeMatches(startFor(f, PORTAL[asOf(f)], BASE), path, '', BASE)) ?? null), [on, view, mine, offered, path, asOf]);
  const step: Step | null = view ? currentStep(view.flow, view.run) : null;
  const key = view ? `${view.flow.id}:${view.run.index}` : '';
  const shown = ui && ui.key === key ? ui : null;
  const here = shown ? shown.here : true;
  const pos = useMemo(() => {
    if (!view || !step) return null;
    const p = place(shown?.ring ?? null, { w, h: cardH }, { w: win.width, h: win.height }, [{ x: win.width - e.right - HIT - 2 * space.l, y: win.height - bottom - HIT - space.xl, w: HIT + 2 * space.l, h: HIT + space.xl }]);
    // never on the tabs or under an edge the phone keeps
    return { x: Math.min(Math.max(p.x, left + space.l), win.width - e.right - space.l - w), y: Math.max(p.y, e.top + space.s) };
  }, [view, step, shown, cardH, win, bottom, w, left, e]);
  const card = useRef(new Animated.Value(reduce ? 1 : 0)).current;
  useEffect(() => { if (reduce) { card.setValue(1); return; } card.setValue(0); Animated.timing(card, { toValue: 1, duration: motion.t2, easing: Easing.bezier(0.4, 0, 0.2, 1), useNativeDriver: true }).start(); }, [key, reduce, card]);

  useEffect(() => { offerGuide({ has: mine.length > 0, on: on || view !== null }, () => setMenu((m) => !m)); }, [mine.length, on, view]);
  useEffect(() => () => offerGuide({ has: false, on: false }, () => {}), []);

  if (!mine.length) return null;
  const groups = menu ? pageFirst(mine, view?.run.portal ?? PORTAL[asOf(mine[0]!)], path, '', [BASE]) : { here: [], rest: [] };
  const item = (f: Flow) => (
    <Pressy key={f.id} label={`${f.title}. ${f.summary}`} onPress={() => start(f.id)}>
      <View style={{ paddingVertical: space.s }}><Text style={{ color: c.text, fontWeight: '700', fontSize: type.body }}>{f.title}</Text><Text style={{ color: c.text2, fontSize: type.small }}>{f.summary}</Text></View>
    </Pressy>
  );
  const pg = view ? progress(view.run) : null;
  const href = step?.href ?? null;
  return (
    <>
      {menu ? (
        <View accessibilityViewIsModal style={{ position: 'absolute', right: e.right + space.s, top: e.top + BAR, width: w, maxHeight: win.height - e.top - BAR - bottom, backgroundColor: c.card, borderRadius: radius.outer, borderWidth: 1, borderColor: c.line, overflow: 'hidden' }}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.l, gap: space.s }}>
          <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} onPress={() => keepOn(!on)} style={{ minHeight: HIT, justifyContent: 'center' }}>
            <Text style={{ color: c.text, fontWeight: '700', fontSize: type.body }}>{on ? '✓ ' : ''}Keep Guide me on</Text>
            <Text style={{ color: c.text2, fontSize: type.small }}>On the first page of a workflow, it offers to walk you through it.</Text>
          </Pressable>
          {groups.here.length ? <><Text style={{ color: c.text2, fontSize: type.small, fontWeight: '700' }}>On this page</Text>{groups.here.map(item)}</> : null}
          {groups.rest.length ? <><Text style={{ color: c.text2, fontSize: type.small, fontWeight: '700' }}>{groups.here.length ? 'Everything else' : 'Walk me through'}</Text>{groups.rest.map(item)}</> : null}
          {view ? <Button kind="quiet" title="Stop the guide" onPress={() => { setMenu(false); finish('exited'); }} /> : null}
          </ScrollView>
        </View>
      ) : null}
      {view && step && shown?.ring ? <View pointerEvents="none" style={{ position: 'absolute', left: shown.ring.x, top: shown.ring.y, width: shown.ring.w, height: shown.ring.h, borderRadius: radius.inner, borderWidth: 3, borderColor: c.ink }} /> : null}
      {view && step && pg && pos ? (
        <Animated.View accessibilityLiveRegion="polite" onLayout={(e) => setCardH(Math.round(e.nativeEvent.layout.height))}
          style={{ position: 'absolute', left: pos.x, top: pos.y, width: w, opacity: card, backgroundColor: c.card, borderRadius: radius.outer, borderWidth: 1, borderColor: c.line, padding: space.l, gap: space.s }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.s }}>
            <Text style={{ color: c.ink, fontWeight: '700', fontSize: type.small, flex: 1 }}>{view.flow.title}</Text>
            <Text style={{ color: c.text2, fontSize: type.small }}>Step {pg.at} of {pg.of}</Text>
          </View>
          <View style={{ height: 4, borderRadius: 2, backgroundColor: c.surface }}><View style={{ height: 4, borderRadius: 2, backgroundColor: c.ink, width: `${Math.round((pg.at / pg.of) * 100)}%` }} /></View>
          <P>{step.text}</P>
          {!here && href ? <Button kind="quiet" title="Go to the page" onPress={() => goTo(href)} /> : null}
          {shown?.nextOk && step.done && !step.read ? <Text accessibilityRole="text" style={{ color: c.ok, fontSize: type.small, fontWeight: '700' }}>✓ Done</Text> : null}
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <View style={{ flex: 1 }}><Button kind="quiet" title="Back" onPress={() => act('back')} disabled={view.run.index === 0} /></View>
            <View style={{ flex: 1 }}><Button kind="quiet" title="Skip" onPress={() => act('skip')} /></View>
            <View style={{ flex: 1 }}><Button title={view.run.index + 1 >= view.run.steps.length ? 'Finish' : 'Next'} onPress={() => act('next')} disabled={!shown?.nextOk} /></View>
          </View>
          <Button kind="quiet" title="Exit the guide" onPress={() => finish('exited')} />
        </Animated.View>
      ) : null}
      {!view && offer ? (
        <View style={{ position: 'absolute', left: left + space.l, bottom, width: w, backgroundColor: c.card, borderRadius: radius.outer, borderWidth: 1, borderColor: c.line, padding: space.l, gap: space.s }}>
          <P>Guide me through {offer.title.charAt(0).toLowerCase() + offer.title.slice(1)}?</P>
          <View style={{ flexDirection: 'row', gap: space.s }}>
            <View style={{ flex: 1 }}><Button title="Start" onPress={() => start(offer.id)} /></View>
            <View style={{ flex: 1 }}><Button kind="quiet" title="Not now" onPress={() => setOffered([...offered, offer.id])} /></View>
          </View>
        </View>
      ) : null}
      {done ? <View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: left + space.l, bottom, width: w, backgroundColor: c.card, borderRadius: radius.outer, borderWidth: 1, borderColor: c.line, padding: space.l }}><Text style={{ color: c.ok, fontSize: type.body, fontWeight: '700' }}>✓ {done}: all done.</Text></View> : null}
    </>
  );
}
