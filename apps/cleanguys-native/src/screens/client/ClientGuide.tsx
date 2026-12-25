import { Text, View } from 'react-native';
import { Card, H2, P, Photo, Badge } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { Screen } from '../../guide-scroll';
import { radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import type { GuideBlock } from '../../api/client';
import { Loaded, cl, useLoad } from './parts';
import { Title } from '../../ui/title';

function Block({ b, site }: { b: GuideBlock; site: string }) {
  const { c } = useTheme();
  switch (b.t) {
    case 'h2': return <H2>{b.text}</H2>;
    case 'h3': return <Text accessibilityRole="header" style={{ fontSize: type.h3, fontWeight: '600', color: c.text }}>{b.text}</Text>;
    case 'p': return <P>{b.text}</P>;
    case 'steps': return <View style={{ gap: space.s }}>{b.items.map((t, i) => <View key={i} style={{ flexDirection: 'row', gap: space.m }}><Text style={{ width: 24, fontWeight: '700', color: c.ink }}>{b.start + i}</Text><View style={{ flex: 1 }}><P>{t}</P></View></View>)}</View>;
    case 'ul': return <View style={{ gap: space.xs }}>{b.items.map((t, i) => <View key={i} style={{ flexDirection: 'row', gap: space.s }}><Text style={{ color: c.text2 }}>{'•'}</Text><View style={{ flex: 1 }}><P>{t}</P></View></View>)}</View>;
    case 'tip': case 'warn': return <View style={{ padding: space.m, borderRadius: radius.inner, backgroundColor: c.surface, gap: space.xs }}>{b.label ? <Badge kind={b.t === 'warn' ? 'bad' : 'ok'}>{b.label}</Badge> : null}<P>{b.text}</P></View>;
    case 'flow': return <View style={{ gap: space.s }}>{b.items.map((x, i) => <Card key={i}><P>{i + 1}. {x.title}</P><P quiet>{x.detail}</P></Card>)}</View>;
    case 'table': return <View style={{ gap: space.s }}>{b.rows.map((r, i) => <Card key={i}>{r.map((cell, k) => <P key={k} quiet={k > 0}>{b.head[k] ? `${b.head[k]}: ` : ''}{cell}</P>)}</Card>)}</View>;
    case 'img': return <View style={{ gap: space.xs }}><Photo uri={`${site}${b.src}`} alt={b.alt || b.caption || 'Guide picture'} ratio={b.phone ? 390 / 645 : 16 / 10} />{b.caption ? <P quiet>{b.caption}</P> : null}</View>;
  }
}
/** The client guide inside the account, as the website's guide page. */
export function ClientGuide() {
  const s = useLoad(cl.guide);
  return (
    <Loaded s={s}>{(d) => d.guide ? (
      <Screen>
        <Title>{d.guide.title}</Title>
        {d.guide.blurb ? <P quiet>{d.guide.blurb}</P> : null}
        {d.guide.sections.map((sec) => <Card key={sec.slug}><H2>{sec.title}</H2>{sec.blurb ? <P quiet>{sec.blurb}</P> : null}{sec.blocks.map((b, i) => <Block key={i} b={b} site={d.guide!.site} />)}</Card>)}
      </Screen>
    ) : <Screen><Empty title="The guide is not available right now" body="Try again in a minute." /></Screen>}</Loaded>
  );
}
