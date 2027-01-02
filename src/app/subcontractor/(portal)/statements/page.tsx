import Link from 'next/link';
import { monthName } from '@/features/money/days';
import { StatementLines, type Statement } from '@/features/money/StatementLines';
import { Card, Empty, PageTitle } from '@/features/staff/ui';
import { COPY } from '@/features/subs/copy';
import { subCall } from '@/server/sub';

/** The company's monthly statements, each after CleanGuys Finance approved it. */
export default async function SubStatements() {
  const list = await subCall<Statement[]>('sub_statements');
  return (
    <>
      <PageTitle title={COPY.statements.title} sub={COPY.statements.sub} />
      <p className="mb-4 text-sm"><Link href="/subcontractor/earnings" className="inline-flex min-h-11 items-center font-semibold underline">{COPY.statements.back}</Link></p>
      {list.length === 0 ? <Empty>{COPY.statements.empty}</Empty> : <div className="space-y-6" data-testid="sub-statements">{list.map((s) => (
        <Card key={s.id} title={monthName(s.month)} action={<a className="inline-flex min-h-11 items-center text-sm font-semibold underline" href={`/subcontractor/statements/${s.id}/pdf`}>{COPY.statements.pdf}</a>}>
          <p className="mb-2 text-sm text-slate-700">{s.number}</p><StatementLines s={s} />
        </Card>))}</div>}
    </>
  );
}
