import { useState } from 'react';
import { View } from 'react-native';
import { P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { dollars } from '../../api/staff';
import type { Statement } from '../../api/crew';
import type { ScreenProps } from '../../slice';
import { monthName, OpenFile, signed, StatementLines } from '../statement';
import { ActForm, Chips, Go, ListPage, useRead, staff, when } from './parts';

// The site's /staff/statements: one page a month for each crew company. Finance approves; only then the company sees it.
type Row = Statement & { approved_at: string | null; approved_by: string | null };
interface Data { on: boolean; day: number; months: string[]; statements: Row[] }

export function StaffStatements({ params }: Partial<ScreenProps>) {
  const on = params?.on ?? '';
  const [month, setMonth] = useState(''); const [open, setOpen] = useState(on);
  const r = useRead<Data>('statements', { ...(month ? { month } : {}), ...(on && !month ? { on } : {}) }); const d = r.data;
  const rows = [...(d?.statements ?? [])].sort((a, b) => Number(b.status === 'draft') - Number(a.status === 'draft'));
  const drafts = rows.filter((s) => s.status === 'draft').length;
  return (
    <ListPage<Row> title="Company statements" sub={d ? (d.on ? `Drafted on day ${d.day} of each month for the month before. A company sees its statement after you approve it.` : 'Drafts by themselves are off. An Admin turns them on in Settings.') : undefined} read={r} rows={rows}
      top={<View style={{ gap: space.m }}><P quiet>{`${drafts} to approve`}</P>{(d?.months.length ?? 0) > 1 ? <Chips label="Month" value={month} onChange={setMonth} options={[['', 'All'], ...d!.months.slice(0, 12).map((m) => [m, monthName(m)] as const)]} /> : null}</View>}
      empty="No statement yet." keyOf={(s) => s.id}
      render={(s) => (
        <View style={{ gap: space.s }}>
          <Go title={`${s.company}, ${monthName(s.month)}`} status={s.status} detail={`${s.number}. Earned ${dollars(s.earned_cents + s.tips_cents)}, paid ${dollars(s.paid_cents)}, carried forward ${signed(s.closing_cents)}${s.approved_at ? `. Approved ${when(s.approved_at)}${s.approved_by ? ` by ${s.approved_by}` : ''}` : ''}`} onPress={() => setOpen(open === s.id ? '' : s.id)} />
          {open === s.id ? <>
            <StatementLines s={s} />
            <OpenFile label="Download PDF" alt={s.number} get={() => staff.paper('statement', s.id)} />
            {s.status === 'draft' ? <>
              <ActForm name="approveStatement" label="Approve and send" hidden={{ id: s.id, closing_cents: String(s.closing_cents) }} fields={[{ k: 'note', label: 'Note for the company (optional)', max: 500 }]} onDone={r.reload} />
              <ActForm name="redoStatement" label="Work it out again" kind="quiet" hidden={{ id: s.id }} onDone={r.reload} />
            </> : null}
          </> : null}
        </View>
      )} />
  );
}
