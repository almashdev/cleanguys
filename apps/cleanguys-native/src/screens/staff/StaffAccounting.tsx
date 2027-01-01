import { useState } from 'react';
import { Share } from 'react-native';
import { isoDay } from '@almash/kit/time';
import { Button, Field, Note, P } from '@almash/kit/native-app/ui';
import { Empty, Lined, LinkRow } from '../../ui/rows';
import type { ScreenProps } from '../../slice';
import { DateField } from '../../ui/fields';
import { ActForm, Chips, Page, Section, useMe, useRead, type F } from './parts';

// The site's /staff/accounting: CleanGuys' own books. The tables are the site's own (features/staff/ledger, sent with
// the read), so the app shows what the page shows. Finance and Admin record expenses, write and reverse manual entries,
// close months, and share any view as CSV.
type Table = { title: string; head: string[]; rows: string[][] };
interface D { from?: string; to?: string; problems?: number; accounts?: Array<{ code: string; name: string; expense: boolean }>; periods?: Array<{ month: string; closed_at: string; by: string | null }>; tables: Table[]; csv: string; views: Record<string, string> }
const LINES = [1, 2, 3, 4];

export function StaffAccounting({ params }: Partial<ScreenProps>) {
  const me = useMe();
  const [view, setView] = useState(params?.view ?? 'tb');
  const [range, setRange] = useState<{ from: string; to: string; account: string }>({ from: params?.from ?? '', to: params?.to ?? '', account: params?.account ?? '' });
  const [draft, setDraft] = useState(range);
  const q = { view, ...(range.from ? { from: range.from } : {}), ...(range.to ? { to: range.to } : {}), ...(view === 'gl' && /^\d{4}$/.test(range.account) ? { account: range.account } : {}) };
  const r = useRead<D>('accounting', q); const d = r.data;
  const asOf = view === 'tb' || view === 'bs';
  const accounts = d?.accounts ?? []; const periods = d?.periods ?? [];
  const pick = (expense: boolean): F['options'] => [...(expense ? [] : [['', 'None'] as const]), ...accounts.filter((a) => !expense || a.expense).map((a) => [a.code, `${a.code} ${a.name}`] as const)];
  return (
    <Page title="Accounting" sub="CleanGuys keeps its own books. Every payment, refund, payout, tip, card fee, chargeback and expense is posted as a balanced entry within five minutes, once. Amounts in CAD." error={r.error} reload={r.reload}>
      <Chips label="Accounting views" options={Object.entries(d?.views ?? { tb: 'Trial balance' })} value={view} onChange={setView} />
      {asOf ? null : <DateField label="From" value={draft.from || String(d?.from ?? '')} onChange={(t) => setDraft({ ...draft, from: t })} />}
      <DateField label={asOf ? 'As of' : 'To'} value={draft.to || String(d?.to ?? '')} onChange={(t) => setDraft({ ...draft, to: t })} />
      {view === 'gl' ? <Field label="Account (blank: all)" value={draft.account} onChangeText={(t) => setDraft({ ...draft, account: t })} keyboardType="number-pad" maxLength={4} /> : null}
      <Button title="Show" onPress={() => setRange(draft)} />
      {d ? <Button kind="quiet" title="Share as CSV" onPress={() => Share.share({ message: d.csv, title: `CleanGuys ${d.views[view] ?? view}` })} /> : null}
      {Number(d?.problems) > 0 ? <Note kind="bad">{Number(d?.problems)} money events could not be posted. They are on the To do list for Finance.</Note> : null}
      {r.loading && !d ? <P quiet>Loading the books.</P> : null}
      {(d?.tables ?? []).map((t, i) => (
        <Section key={t.title} title={t.title} i={i}>
          {t.rows.length === 0 ? <Empty title="Nothing in this period." /> : <Lined>{t.rows.map((row, k) => { const own = /^\d{4}$/.test(row[0] ?? '') ? 2 : 1; // an account number and its name are one title
            return <LinkRow key={k} title={row.slice(0, own).filter(Boolean).join(' ')} detail={row.map((c, j) => (j < own || !c ? '' : t.head[j] ? `${t.head[j]}: ${c}` : c)).filter(Boolean).join(' · ')} />; })}</Lined>}
        </Section>))}
      {view === 'journal' && d ? <>
        <Section title="Record an expense">
          <ActForm name="addExpense" label="Record the expense" onDone={r.reload} fields={[
            { k: 'spent_on', label: 'Paid on', type: 'date', need: 'the day it was paid' }, { k: 'account', label: 'For', type: 'select', options: pick(true) },
            { k: 'vendor', label: 'Paid to', max: 120, need: 'who it was paid to' }, { k: 'amount', label: 'Total with tax ($)', type: 'money', need: 'the total' },
            { k: 'tax', label: 'GST/HST on the bill ($)', type: 'money' },
            { k: 'paid_from', label: 'Paid from', type: 'select', options: [['1010', 'Bank account'], ['1020', 'Cash'], ['1000', 'Card processor balance (Airwallex)']] },
            { k: 'memo', label: 'Note', max: 300 }]} />
          <P quiet>The GST/HST is an input tax credit on line 106 of the return. Keep the receipt.</P>
        </Section>
        <Section title="Write a manual entry">
          <P quiet>For what the books do not post themselves: a remittance to the CRA, an opening balance, a correction. Debits must equal credits. Entries are never changed; reverse one instead.</P>
          <ActForm name="postEntry" label="Post the entry" onDone={r.reload} fields={[
            { k: 'posted_on', label: 'Date', type: 'date' }, { k: 'memo', label: 'What it is for', max: 300, need: 'what it is for' }, { k: 'ref', label: 'Reference (optional)', max: 80 },
            ...LINES.flatMap((i): F[] => [{ k: `account_${i}`, label: `Account ${i}`, type: 'select', options: pick(false) }, { k: `debit_${i}`, label: `Debit ${i}`, type: 'money' }, { k: `credit_${i}`, label: `Credit ${i}`, type: 'money' }])]} />
        </Section>
        <Section title="Reverse an entry">
          <ActForm name="postEntry" label="Reverse it" kind="quiet" hidden={{ action: 'reverse' }} onDone={r.reload} fields={[{ k: 'id', label: 'Entry number', type: 'int', need: 'the entry number' }]} />
        </Section>
        <Section title="Close a month">
          <P quiet>A closed month takes no manual entry or expense; anything posted for it by itself lands on the first open day after. Close a month once the bank and Airwallex statements match.</P>
          <ActForm name="closeMonth" label="Close the month" onDone={r.reload} fields={[{ k: 'month', label: 'Month (any day in it)', type: 'date', need: 'the month' }]} />
          {periods.length ? periods.map((p) => <P key={p.month}>{`${String(p.month).slice(0, 7)} closed ${isoDay(p.closed_at)}${p.by ? ` by ${p.by}` : ''}`}</P>) : <P quiet>No month is closed yet.</P>}
          {me?.role === 'admin' && periods.length ? <ActForm name="closeMonth" label="Reopen" kind="quiet" hidden={{ action: 'reopen' }} onDone={r.reload} fields={[{ k: 'month', label: 'Month', type: 'select', options: periods.map((p) => [p.month, String(p.month).slice(0, 7)] as const) }]} /> : null}
        </Section>
      </> : null}
    </Page>
  );
}
