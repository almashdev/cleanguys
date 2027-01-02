import { Card, H2, P } from '@almash/kit/native-app/ui';
import { Title } from '../../ui/title';
import { monthName, OpenFile, StatementLines } from '../statement';
import { PageList, crewApi, useLoad, Waiting } from './parts';

/** Statements (/subcontractor/statements): the company's monthly pages, each after CleanGuys Finance approved it. */
export function CrewStatements() {
  const { data: d, err, offline, reload } = useLoad(() => crewApi.statements());
  if (!d) return <PageList items={[<Waiting key="w" err={err} offline={offline} retry={reload} />]} onRefresh={reload} />;
  return <PageList onRefresh={reload} items={[
    <Title key="t">{d.copy.title}</Title>, <P key="s" quiet>{d.copy.sub}</P>,
    ...(d.rows.length ? d.rows.map((s) => <Card key={s.id}><H2>{monthName(s.month)}</H2><P quiet>{s.number}</P><StatementLines s={s} /><OpenFile label={d.copy.pdf ?? 'Download PDF'} alt={s.number} get={() => crewApi.statementPdf(s.id)} /></Card>) : [<P key="e" quiet>{d.copy.empty}</P>])
  ]} />;
}
