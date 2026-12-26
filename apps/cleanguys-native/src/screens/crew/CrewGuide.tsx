import { Text } from 'react-native';
import { Card, H2, P, Row } from '@almash/kit/native-app/ui';
import { type } from '@almash/kit/native-app/theme';
import { useTheme } from '@almash/kit/native-app/theme';
import { guideBlocks, type GuideBlock, type Run } from '../../api/crew-guide';
import { PageList, crewApi, useLoad, useSearch, Waiting } from './parts';
import { Title } from '../../ui/title';

function Runs({ runs, quiet }: { runs: Run[]; quiet?: boolean }) {
  const { c } = useTheme();
  return <Text style={{ fontSize: type.body, lineHeight: 22, color: quiet ? c.text2 : c.text }}>{runs.map((r, i) => <Text key={i} style={{ fontWeight: r.bold ? '700' : '400', fontStyle: r.italic ? 'italic' : 'normal', color: r.code ? c.ink : undefined }}>{r.text}</Text>)}</Text>;
}
const plain = (r: Run[]) => r.map((x) => x.text).join('');
function Block({ b }: { b: GuideBlock }) {
  switch (b.t) {
    case 'h3': return <H2>{plain(b.runs)}</H2>;
    case 'p': return <Runs runs={b.runs} />;
    case 'ul': return <>{b.items.map((it, i) => <Runs key={i} runs={[{ text: '• ' }, ...it]} />)}</>;
    case 'ol': return <>{b.items.map((it, i) => <Runs key={i} runs={[{ text: `${i + 1}. `, bold: true }, ...it]} />)}</>;
    case 'box': return <Card>{b.label ? <P>{b.label}</P> : null}<Runs runs={b.runs} quiet={!b.warn} /></Card>;
    case 'flow': return <>{b.items.map((x) => <Row key={x.n} title={`${x.n}. ${plain(x.title)}`} detail={plain(x.text)} />)}</>;
    case 'table': return <>{b.rows.map((r, i) => <Card key={i}>{r.map((cell, k) => <Runs key={k} runs={cell} quiet={k > 0} />)}</Card>)}</>;
  }
}

/** Guide (/subcontractor/guide): the subcontractor guide, section by section, searchable. */
export function CrewGuide() {
  const { data: g, err, offline, reload } = useLoad(() => crewApi.guide());
  const s = useSearch(g?.sections ?? [], (x) => `${x.title} ${x.blurb} ${x.html.replace(/<[^>]+>/g, ' ')}`);
  if (!g) return <PageList items={[<Waiting key="w" err={err} offline={offline} retry={reload} />]} onRefresh={reload} />;
  const items = [
    <Title key="t">{g.title}</Title>, ...(g.blurb ? [<P key="s" quiet>{g.blurb}</P>] : []),
    ...s.shown.map((sec) => <Card key={sec.slug}><H2>{sec.title}</H2>{sec.blurb ? <P quiet>{sec.blurb}</P> : null}{guideBlocks(sec.html).map((b, i) => <Block key={i} b={b} />)}</Card>),
    ...(s.shown.length ? [] : [<P key="n" quiet>No section matches.</P>])
  ];
  return <PageList items={items} onRefresh={reload} header={s.bar} onSearch={s.show} />;
}
