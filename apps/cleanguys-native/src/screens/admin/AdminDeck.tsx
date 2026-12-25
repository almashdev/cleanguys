import { useRef } from 'react';
import { View } from 'react-native';
import type { ScrollRef } from '../../rn-types';
import { Card, H2, P, Reveal } from '@almash/kit/native-app/ui';
import { GuideScroll, Screen } from '../../guide-scroll';
import { space } from '@almash/kit/native-app/theme';
import { Chips, Page } from '../staff/parts';
import { useAdminRead } from './parts';
import { Title } from '../../ui/title';

// The site's /admin/deck (kit learn DeckView): the investor deck's slides, then the investor updates written from the
// release notes. The slide tabs jump to their slide, as the site's anchor links do.
type Slide = { kind: 'title' | 'points' | 'text' | 'figures' | 'updates'; title: string; subtitle?: string; points?: string[]; body?: string; figures?: Array<{ label: string; value: string; source: string }>; count?: number; note?: string };
interface Update { id: string; title: string; date: string | null; summary: string; points: string[] }
interface Data { deck: { business: string; title: string; asOf?: string; slides: Slide[] }; updates: Update[] }

function Body({ s, updates }: { s: Slide; updates: Update[] }) {
  switch (s.kind) {
    case 'title': return s.subtitle ? <P>{s.subtitle}</P> : null;
    case 'points': return <View style={{ gap: space.xs }}>{(s.points ?? []).map((p, i) => <P key={i}>{`• ${p}`}</P>)}</View>;
    case 'text': return <P>{s.body}</P>;
    case 'figures': return <View style={{ gap: space.s }}>{(s.figures ?? []).map((f, i) => <View key={i}><P quiet>{f.label}</P><H2>{f.value}</H2><P quiet>{`Source: ${f.source}`}</P></View>)}</View>;
    case 'updates': return updates.length ? <View style={{ gap: space.xs }}>{updates.slice(0, s.count ?? 3).map((u) => <P key={u.id}>{`• ${u.title}${u.date ? ` (${u.date})` : ''}: ${u.summary}`}</P>)}</View> : <P quiet>No release notes yet.</P>;
  }
}

export function AdminDeck() {
  const r = useAdminRead<Data>('deck'); const d = r.data;
  const scroll = useRef<ScrollRef>(null); const at = useRef<Record<string, number>>({});
  if (!d) return <Page title="Investor deck" {...r} />;
  const n = d.deck.slides.length;
  return (
    <Screen scroll={false} pad={false}>
      <GuideScroll ref={scroll} contentContainerStyle={{ padding: space.l, gap: space.m }}>
        <Title>{d.deck.title}</Title>
        {d.deck.asOf ? <P quiet>{`As of ${d.deck.asOf}`}</P> : null}
        <Chips label="Slides" value="" onChange={(k) => scroll.current?.scrollTo({ y: at.current[k] ?? 0, animated: true })}
          options={[...d.deck.slides.map((_, i) => [String(i + 1), String(i + 1)] as const), ['updates', 'Updates'] as const]} />
        {d.deck.slides.map((s, i) => (
          <View key={i} onLayout={(e) => { at.current[String(i + 1)] = e.nativeEvent.layout.y; }}>
            <Reveal i={i}><Card>
              <P quiet>{`${d.deck.business} | ${i + 1} of ${n}`}</P>
              <H2>{s.title}</H2>
              <Body s={s} updates={d.updates} />
              {s.note ? <P quiet>{`Notes: ${s.note}`}</P> : null}
            </Card></Reveal>
          </View>))}
        <View onLayout={(e) => { at.current.updates = e.nativeEvent.layout.y; }}>
          <Card>
            <H2>Investor updates</H2>
            <P quiet>Written from the release notes in docs/releases, newest first.</P>
            {d.updates.length === 0 ? <P quiet>No release notes yet.</P> : d.updates.map((u) => (
              <View key={u.id} style={{ gap: space.xs, paddingTop: space.m }}>
                <P>{`${u.title}${u.date ? ` ${u.date}` : ''}`}</P>
                {u.summary ? <P>{u.summary}</P> : null}
                {u.points.map((p, i) => <P key={i} quiet>{`• ${p}`}</P>)}
              </View>))}
          </Card>
        </View>
      </GuideScroll>
    </Screen>
  );
}
