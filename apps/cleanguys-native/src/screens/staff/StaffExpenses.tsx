import { useRef, useState } from 'react';
import { View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { isoDay } from '@almash/kit/time';
import { Button, Note, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { dollars, longDay } from '../../api/staff';
import type { ScreenProps } from '../../slice';
import { takePhoto } from '../crew/files';
import { chooseDoc } from '../staff-ops/parts';
import { OpenFile } from '../statement';
import { ActForm, Lines, ListPage, Pill, Section, staff, useRead, type F } from './parts';

// The site's /staff/expenses: anybody on staff sends a receipt, Finance books it and writes down when a person's own
// money went back to them. No money moves from here.
interface Row { id: string; spent_on: string; vendor: string; memo: string | null; account: string | null; amount_cents: number; tax_cents: number; paid_from: string; paid_by: string | null; sent_by: string | null; status: string; answer: string | null; repeats: string | null;
  has_receipt: boolean; reimbursed_at: string | null; reimbursed_from: string | null; can_decide: boolean; can_reimburse: boolean; can_undo: boolean; can_add_receipt: boolean }
interface Data { finance: boolean; accounts: Array<{ code: string; name: string }>; staff: Array<{ id: string; name: string }>; due: Array<{ vendor: string; repeats: string; last_on: string; amount_cents: number }>; owed: Array<{ name: string; cents: number }>; expenses: Row[] }
const FROM: Record<string, string> = { '1010': 'the bank', '1020': 'cash', '1000': 'the card processor balance' };
const state = (e: Row) => (e.status === 'waiting' ? 'waits for Finance' : e.status !== 'booked' ? e.status : e.paid_from !== '2230' ? 'booked' : e.reimbursed_at ? 'paid back' : 'to pay back');

/** A form with the picture or PDF of a receipt. The same press twice is one expense: the key changes only after it went through. */
function ReceiptForm({ name, label, fields = [], hidden, needed, kind, onDone }: { name: string; label: string; fields?: F[]; hidden?: Record<string, string>; needed?: boolean; kind?: 'quiet'; onDone: () => void }) {
  const key = useRef(randomUUID()); const [file, setFile] = useState<string | null>(null); const [bad, setBad] = useState<string | null>(null);
  const put = (f: { data: string } | { error: string } | null) => { if (!f) return; if ('error' in f) setBad(f.error); else { setFile(f.data); setBad(null); } };
  return (
    <View style={{ gap: space.m }}>
      <P quiet>{file ? 'The receipt is ready to go.' : needed ? 'Take a picture of the receipt first.' : 'The receipt can come now or later.'}</P>
      <Button kind="quiet" title={file ? 'Take it again' : 'Take a picture of the receipt'} onPress={async () => put(await takePhoto('camera'))} />
      <Button kind="quiet" title="Choose a file (PDF, PNG or JPEG)" onPress={async () => put(await chooseDoc())} />
      {bad ? <Note kind="bad">{bad}</Note> : null}
      {needed && !file ? null : <ActForm name={name} label={label} fields={fields} hidden={hidden} kind={kind} extra={() => ({ request_key: key.current, ...(file ? { receipt: file } : {}) })} onDone={() => { key.current = randomUUID(); setFile(null); onDone(); }} />}
    </View>
  );
}

export function StaffExpenses({ params }: Partial<ScreenProps>) {
  const r = useRead<Data>('expenses'); const d = r.data; const on = params?.on ?? '';
  const today = isoDay(new Date());
  const rows = [...(d?.expenses ?? [])].sort((a, b) => Number(b.id === on) - Number(a.id === on));
  const missing = rows.filter((e) => e.status === 'booked' && !e.has_receipt).length;
  const accounts = [['', 'Choose'] as const, ...(d?.accounts ?? []).map((a) => [a.code, `${a.code} ${a.name}`] as const)];
  const bill: F[] = [{ k: 'spent_on', label: 'Paid on', type: 'date', init: today, need: 'the day it was paid' }, { k: 'vendor', label: 'Paid to', max: 120, need: 'who it was paid to' },
    { k: 'amount', label: 'Total with tax ($)', type: 'money', need: 'the total' }, { k: 'tax', label: 'GST/HST on the bill ($)', type: 'money' }];
  const open = [...(d?.owed ?? []).map((o) => `${o.name} is owed ${dollars(o.cents)}`), ...(d?.due ?? []).map((x) => `${x.vendor} comes back every ${x.repeats}: no bill since ${longDay(x.last_on)} (${dollars(x.amount_cents)})`),
    ...(missing ? [`${missing} booked ${missing === 1 ? 'expense has' : 'expenses have'} no receipt`] : [])];
  return (
    <ListPage<Row> title="Expenses" read={r} rows={rows} empty="No expense yet." keyOf={(e) => e.id}
      sub={d ? (d.finance ? 'Every expense with its receipt. What you record here is in the books at once, your own money after another person books it. No money moves from this page.' : 'Send a receipt and Finance books it. Did you pay with your own money? You see here when it is paid back.') : undefined}
      top={d ? <View style={{ gap: space.m }}>
        {d.finance && open.length ? <Section title="To look at"><Lines items={open} /></Section> : null}
        {d.finance ? <Section title="Record an expense"><ReceiptForm name="addExpense" label="Record the expense" onDone={r.reload} fields={[...bill,
          { k: 'account', label: 'For', type: 'select', options: accounts, need: 'what it was for' },
          { k: 'paid_from', label: 'Who paid', type: 'select', options: [['1010', 'CleanGuys, from the bank'], ['1020', 'CleanGuys, in cash'], ['1000', 'CleanGuys, card processor balance'], ...d.staff.map((s) => [`staff:${s.id}`, `${s.name}, to pay back`] as const)] },
          { k: 'repeats', label: 'Comes back', type: 'select', options: [['', 'One time'], ['month', 'Every month'], ['year', 'Every year']] }, { k: 'memo', label: 'Note', max: 300 }]} /></Section>
          : <Section title="Send a receipt"><ReceiptForm name="sendExpense" label="Send it to Finance" needed onDone={r.reload} fields={[...bill, { k: 'memo', label: 'What it was for', max: 300, need: 'what it was for' },
            { k: 'paid_from', label: 'Who paid', type: 'select', options: [['me', 'I did, pay me back'], ['1010', 'CleanGuys, from the bank'], ['1020', 'CleanGuys, in cash']] }]} /></Section>}
      </View> : null}
      render={(e) => (
        <View style={{ gap: space.s }}>
          <P>{`${dollars(e.amount_cents)} · ${e.vendor}`}</P><Pill value={state(e)} />
          <P quiet>{[longDay(e.spent_on), e.account, e.memo, e.tax_cents ? `HST ${dollars(e.tax_cents)}` : null, e.repeats ? `every ${e.repeats}` : null, `paid ${e.paid_from === '2230' ? `by ${e.paid_by ?? 'a former colleague'}` : `from ${FROM[e.paid_from] ?? 'CleanGuys'}`}`, e.sent_by && e.sent_by !== e.paid_by ? `sent by ${e.sent_by}` : null].filter(Boolean).join(' · ')}</P>
          {e.answer ? <P>{`Finance: ${e.answer}`}</P> : null}
          {e.has_receipt ? <OpenFile label="Open the receipt" alt={`Receipt of ${e.vendor}`} get={() => staff.paper('receipt', e.id)} /> : <P>No receipt yet.</P>}
          {e.can_add_receipt ? <ReceiptForm name="addReceipt" label="Add the receipt" needed hidden={{ id: e.id }} onDone={r.reload} /> : null}
          {e.can_decide ? <>
            <ActForm name="decideExpense" label="Book it" hidden={{ id: e.id, do: 'book' }} onDone={r.reload} fields={[{ k: 'account', label: 'For', type: 'select', options: accounts, need: 'what it was for' }, { k: 'tax', label: 'GST/HST on the bill ($)', type: 'money', init: (e.tax_cents / 100).toFixed(2) }]} />
            <ActForm name="decideExpense" label="Decline" kind="quiet" hidden={{ id: e.id, do: 'decline' }} onDone={r.reload} fields={[{ k: 'answer', label: 'Why (the person reads it)', max: 300, need: 'why' }]} />
          </> : e.status === 'waiting' && d?.finance ? <P quiet>You sent this one, so another person books it.</P> : null}
          {e.can_reimburse ? <ActForm name="reimburseExpense" label={`I paid ${dollars(e.amount_cents)} back`} kind="quiet" hidden={{ id: e.id }} onDone={r.reload} fields={[{ k: 'from', label: 'From', type: 'select', options: [['1010', 'The bank or e-Transfer'], ['1020', 'Cash']] }, { k: 'on', label: 'On', type: 'date', init: today }]} /> : null}
          {e.can_undo ? <ActForm name="reimburseExpense" label="It was not paid back" kind="quiet" hidden={{ id: e.id, do: 'undo' }} onDone={r.reload} /> : null}
        </View>
      )} />
  );
}
