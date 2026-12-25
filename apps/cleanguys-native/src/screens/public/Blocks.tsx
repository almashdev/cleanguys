import { LinkRow } from '../../ui/rows';
import { phoneText } from '../../ui/phone';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Text, useWindowDimensions, View } from 'react-native';
import { Button, Card, H1, H2, P, Photo, Pressy, Reveal, Row } from '@almash/kit/native-app/ui';
import { HIT, radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import { useLayout } from '@almash/kit/native-app/Layout';
import type { Action, Blk, Run } from '../../api/public';
import { FormBlock } from './forms';
import { WashReveal } from './WashReveal';
import { HeroMark } from './HeroMark';

// The block renderer: every page document block as native UI with the site's motion (Reveal rise, press squash, the
// floating bubbles and the self-washing photo of the home hero). Taps go through `open`, which DocView resolves to a
// screen, a section of the page, a phone call, a mail or an outside address.
export type Open = (href: string) => void;

export function Runs({ runs, open, size = 16, center, quiet }: { runs: Run[]; open: Open; size?: number; center?: boolean; quiet?: boolean }) {
  const { c } = useTheme();
  return (
    <Text style={{ fontSize: size, lineHeight: Math.round(size * 1.5), color: quiet ? c.text2 : c.text, textAlign: center ? 'center' : 'left' }}>
      {runs.map((r, i) => (
        <Text key={i} accessibilityRole={r.href ? 'link' : undefined} onPress={r.href ? () => open(r.href!) : undefined}
          style={{ fontWeight: r.b ? '700' : undefined, fontStyle: r.i ? 'italic' : undefined, color: r.href ? c.ink : undefined, textDecorationLine: r.href ? 'underline' : undefined }}>{r.t}</Text>
      ))}
    </Text>
  );
}

function Actions({ actions, open }: { actions: Action[]; open: Open }) {
  return <View style={{ gap: space.s }}>{actions.map((a) => <Button key={a.label} title={a.label} kind={a.kind ?? 'primary'} onPress={() => open(a.href)} />)}</View>;
}

/** The floating bubbles beside the mark of the home hero, clear of its words (the site's fx-float): slow drift up and down, off with reduced motion. */
function Bubbles() {
  const { c, reduce } = useTheme();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (reduce) return;
    const a = Animated.loop(Animated.sequence([Animated.timing(v, { toValue: 1, duration: 3200, easing: Easing.inOut(Easing.ease), useNativeDriver: true }), Animated.timing(v, { toValue: 0, duration: 3200, easing: Easing.inOut(Easing.ease), useNativeDriver: true })]));
    a.start();
    return () => a.stop();
  }, [reduce, v]);
  const dy = v.interpolate({ inputRange: [0, 1], outputRange: [0, -10] });
  const dot = (size: number, top: number, side: { left?: number; right?: number }, k: number) => (
    <Animated.View pointerEvents="none" key={k} style={{ position: 'absolute', top, ...side, width: size, height: size, borderRadius: size / 2, borderWidth: 1, borderColor: c.ink, backgroundColor: c.surface, opacity: 0.55, transform: [{ translateY: k % 2 ? dy : Animated.multiply(dy, -1) }] }} />
  );
  return <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 220 }}>{dot(56, 16, { right: 8 }, 0)}{dot(24, 74, { right: 76 }, 1)}{dot(36, 0, { right: 128 }, 2)}</View>;
}

function Hero({ b, open, i }: { b: Extract<Blk, { type: 'hero' }>; open: Open; i: number }) {
  const { c } = useTheme();
  const rich = !!b.wash || !!b.mark; const low = useWindowDimensions().height < 500;
  const photo = b.image ? <Reveal i={i}><Photo uri={b.image} alt={b.imageAlt ?? b.title} ratio={low ? 16 / 6 : 16 / 10} /></Reveal> : null; // on a phone on its side it goes under the words, so the title shows
  return (
    <View style={{ gap: space.m }}>
      {b.wash ? <Bubbles /> : null}
      {low ? null : photo}
      {b.mark ? <Reveal i={0}><HeroMark /></Reveal> : null}
      {b.eyebrow ? <Reveal i={1}><View style={{ alignSelf: 'flex-start', backgroundColor: c.surface, borderRadius: 999, paddingHorizontal: space.m, paddingVertical: space.xs }}><Text style={{ color: c.ink2, fontWeight: '600', fontSize: type.small }}>{b.eyebrow}</Text></View></Reveal> : null}
      <Reveal i={2}>
        {rich
          ? <Text accessibilityRole="header" style={{ fontSize: type.display, lineHeight: 38, fontWeight: '700', color: c.text, textTransform: 'uppercase' }}>{b.title}{b.accent ? <Text style={{ color: c.ink }}> {b.accent}</Text> : null}</Text>
          : <H1>{b.title}</H1>}
      </Reveal>
      {b.lead ? <Reveal i={3}><P quiet>{b.lead}</P></Reveal> : null}
      {b.actions?.length ? <Reveal i={4}><Actions actions={b.actions} open={open} /></Reveal> : null}
      {b.points?.length ? <Reveal i={5}><View style={{ gap: space.xs }}>{b.points.map((p) => <View key={p} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}><View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: c.ink }} /><Text style={{ color: c.text, fontWeight: '600', fontSize: type.body, flex: 1 }}>{p}</Text></View>)}</View></Reveal> : null}
      {low ? photo : null}
      {b.wash ? <Reveal i={3}><WashReveal {...b.wash} /></Reveal> : null}
    </View>
  );
}

function CardsBlock({ b, open }: { b: Extract<Blk, { type: 'cards' }>; open: Open }) {
  const { c } = useTheme();
  const cols = useLayout().columns;
  return (
    <View style={{ gap: space.m, flexDirection: cols > 1 ? 'row' : 'column', flexWrap: 'wrap' }}>
      {b.items.map((it, i) => (
        <View key={`${it.title}${i}`} style={{ width: cols > 1 ? `${100 / cols - 2}%` : '100%', flexGrow: 1 }}>
        <Reveal i={i}>
          <Card onPress={it.href ? () => open(it.href!) : undefined}>
            {it.image && b.layout !== 'compact' ? <Photo uri={it.image} alt={it.title} ratio={16 / 9} /> : null}
            {it.badge ? <Text style={{ color: c.text2, fontSize: type.small }}>{it.badge}</Text> : null}
            <H2>{it.title}</H2>
            {it.body ? <P quiet>{it.body}</P> : null}
            {it.cta ? <Text style={{ color: c.ink, fontWeight: '600', fontSize: type.body }}>{it.cta}</Text> : null}
          </Card>
        </Reveal>
        </View>
      ))}
    </View>
  );
}

function Faq({ items }: { items: Array<{ question: string; answer: string }> }) {
  const { c } = useTheme();
  const [at, setAt] = useState<number | null>(null);
  return (
    <View>
      {items.map((q, i) => (
        <Reveal key={q.question} i={i}>
          <View style={{ borderBottomWidth: 1, borderColor: c.line }}>
            <Pressy label={q.question} onPress={() => setAt(at === i ? null : i)}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, paddingVertical: space.m }}>
                <Text accessibilityRole="header" style={{ flex: 1, fontSize: type.h3, fontWeight: '700', color: c.text }}>{q.question}</Text>
                <Text style={{ color: c.ink, fontSize: type.h2, fontWeight: '700' }}>{at === i ? '-' : '+'}</Text>
              </View>
            </Pressy>
            {at === i ? <Reveal><View style={{ paddingBottom: space.m }}><P quiet>{q.answer}</P></View></Reveal> : null}
          </View>
        </Reveal>
      ))}
    </View>
  );
}

function Chip({ label, onPress }: { label: string; onPress?: () => void }) {
  const { c } = useTheme();
  const body = <View style={{ minHeight: HIT, justifyContent: 'center', paddingHorizontal: space.l, paddingVertical: space.s, borderRadius: HIT / 2, backgroundColor: c.surface }}><Text style={{ color: c.text, fontSize: type.body, fontWeight: '500' }}>{label}</Text></View>;
  return onPress ? <Pressy onPress={onPress} role="link" label={label} style={{ maxWidth: '100%' }}>{body}</Pressy> : <View style={{ maxWidth: '100%', minHeight: 36, justifyContent: 'center', paddingHorizontal: space.m, borderRadius: 999, backgroundColor: c.surface }}><Text style={{ color: c.text, fontSize: type.body, fontWeight: '500' }}>{label}</Text></View>;
}

export function BlockView({ b, open, i }: { b: Blk; open: Open; i: number }): ReactNode {
  const { c } = useTheme();
  switch (b.type) {
    case 'hero': return <Hero b={b} open={open} i={i} />;
    case 'heading': return <Reveal i={i}><View style={{ paddingTop: b.level === 3 ? space.s : space.l }}>{b.level === 3 ? <Text accessibilityRole="header" style={{ fontSize: type.h3, fontWeight: '700', color: c.text, textAlign: b.center ? 'center' : 'left' }}>{b.text}</Text> : b.center ? <View style={{ alignItems: 'center' }}><H2>{b.text}</H2></View> : <H2>{b.text}</H2>}</View></Reveal>;
    case 'text': return <Runs runs={b.runs} open={open} size={b.size === 'lead' ? 18 : b.size === 'small' ? 13 : 16} center={b.center} quiet={b.size === 'lead' || b.size === 'small'} />;
    case 'list': return <View style={{ gap: space.s }}>{b.items.map((it, n) => <View key={n} style={{ flexDirection: 'row', gap: space.m }}><Text style={{ color: c.ink, fontWeight: '700', fontSize: type.body, minWidth: 20 }}>{b.ordered ? `${n + 1}.` : '✓'}</Text><View style={{ flex: 1 }}><Runs runs={it} open={open} /></View></View>)}</View>;
    case 'cards': return <CardsBlock b={b} open={open} />;
    case 'steps': return <View style={{ gap: space.l }}>{b.items.map((s, n) => (
      <Reveal key={s.title} i={n}>
        <View style={{ flexDirection: 'row', gap: space.m }}>
          <View accessibilityElementsHidden style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c.ink, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.onInk, fontWeight: '700', fontSize: type.h3 }}>{n + 1}</Text></View>
          <View style={{ flex: 1, gap: space.xs }}><H2>{s.title}</H2><P quiet>{s.body}</P>{s.who ? <Text style={{ color: c.text, fontWeight: '600', fontSize: type.small }}>Who: {s.who}</Text> : null}</View>
        </View>
      </Reveal>))}</View>;
    case 'faq': return <Faq items={b.items} />;
    case 'image': return <Reveal i={i}><Photo uri={b.src} alt={b.alt} ratio={b.ratio} /></Reveal>;
    case 'cta': return <Reveal i={i}><View style={{ backgroundColor: c.surface, borderRadius: radius.outer, padding: space.l, gap: space.m }}><H2>{b.title}</H2>{b.body ? <P quiet>{b.body}</P> : null}<Actions actions={b.actions} open={open} /></View></Reveal>;
    case 'stats': return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>{b.items.map((s, n) => <View key={s.label} style={{ flexGrow: 1, flexBasis: 140 }}><Reveal i={n}><View style={{ alignItems: 'center', gap: space.xs }}><Text style={{ color: c.ink, fontWeight: '700', fontSize: type.h1 }}>{s.value}</Text><Text style={{ color: c.text2, fontSize: type.small, textAlign: 'center' }}>{s.label}</Text></View></Reveal></View>)}</View>;
    case 'chips': return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{b.items.map((it) => <Chip key={it.label + (it.href ?? '')} label={it.label} onPress={it.href ? () => open(it.href!) : undefined} />)}</View>;
    case 'links': return <View>{b.title ? <H2>{b.title}</H2> : null}{b.items.map((l) => <LinkRow key={l.label + l.href} title={l.label} onPress={() => open(l.href)} />)}</View>;
    case 'table': return (
      <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: radius.inner, overflow: 'hidden' }}>
        {[b.head, ...b.rows].map((r, n) => <View key={n} style={{ flexDirection: 'row', backgroundColor: n === 0 ? c.surface : c.card, borderTopWidth: n ? 1 : 0, borderColor: c.line }}>{r.map((cell, k) => <Text key={k} style={{ flex: 1, padding: space.s, fontSize: type.small, fontWeight: n === 0 || k === 0 ? '700' : '400', color: c.text }}>{cell}</Text>)}</View>)}
      </View>);
    case 'callout': return <View style={{ borderLeftWidth: 4, borderColor: b.tone === 'warn' ? c.bad : c.ink, backgroundColor: c.surface, padding: space.m, borderRadius: radius.inner }}><Runs runs={b.runs} open={open} /></View>;
    case 'contact': return (
      <Card>
        <LinkRow icon="phone" title={`Phone and text: ${phoneText(b.phoneDisplay)}`} onPress={() => open(`tel:${b.phone}`)} />
        <LinkRow icon="mail" title={`Email: ${b.email}`} onPress={() => open(`mailto:${b.email}`)} />
        <Row title={`Hours: ${b.hours}`} />
      </Card>);
    case 'form': return <Reveal i={i}><FormBlock spec={b.form} open={open} /></Reveal>;
    case 'divider': return <View style={{ height: 1, backgroundColor: c.line, marginVertical: space.s }} />;
  }
}
