import { useState } from 'react';
import { Button, P } from '@almash/kit/native-app/ui';
import { dollars } from '../../api/staff';
import { ActForm, when, type F } from './parts';

// A payment by hand, put right (the site's Put it right and The e-Transfer did not work forms), on a job and on Payments.
export const METHODS = [['etransfer', 'E-transfer'], ['cash', 'Cash'], ['cheque', 'Cheque'], ['bank', 'Bank transfer'], ['other', 'Other']] as const;
export const ANYWAY: F = { k: 'anyway', label: 'Record it anyway', type: 'switch' };
export interface FixPay { id: string; reference: string; amount_cents: number; created_at: string; from_bank?: boolean; can_fix?: boolean }

type Inv = { id: string; number: string; amount_cents: number };
/** Which invoice the money is for, asked only when a job has more than one open. */
export const whichInvoice = (k: 'invoice_id' | 'ref', open: Inv[]): F[] => (open.length < 2 ? [] : [{ k, label: 'Which invoice', type: 'select', need: 'which invoice', options: open.map((i) => [k === 'ref' ? i.number : i.id, `${i.number}, ${dollars(i.amount_cents)}`] as const) }]);
export function NoTransfer({ hidden, open: owed = [], onDone }: { hidden: Record<string, string>; open?: Inv[]; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  return <><Button kind="quiet" title="The e-Transfer did not work" onPress={() => setOpen(!open)} />
    {open ? <ActForm name="declineETransfer" label="Tell the client" kind="quiet" hidden={hidden} onDone={onDone} fields={[...whichInvoice('ref', owed), { k: 'reason', label: 'What went wrong (the client reads it)', max: 300, need: 'what went wrong' }]} /> : null}</>;
}

/** On a job, on an invoice to anyone, or with no job on Payments: the last two can also be given back. */
export function FixPayment({ job, invoice, payments, onDone }: { job?: string; /** an invoice that is not one job's */ invoice?: string; payments: FixPay[]; onDone: () => void }) {
  const [id, setId] = useState('');
  return <>{payments.map((p) => <ViewOne key={p.id} p={p} job={job} invoice={invoice} open={id === p.id} toggle={() => setId(id === p.id ? '' : p.id)} onDone={onDone} />)}</>;
}
function ViewOne({ p, job, invoice, open, toggle, onDone }: { p: FixPay; job?: string; invoice?: string; open: boolean; toggle: () => void; onDone: () => void }) {
  return <><Button kind="quiet" title={`Put right: ${dollars(p.amount_cents)}, ${when(p.created_at)}`} onPress={toggle} />
    {open ? <>
      <P quiet>No money moves. The payment stays in the history, and the client gets one email.</P>
      <ActForm name="fixPayment" label="Put it right" kind="quiet" hidden={{ payment_id: p.id, ...(job ? { job_id: job } : invoice ? { invoice_id: invoice } : {}) }} onDone={onDone} fields={[
        { k: 'do', label: 'What to do', type: 'select', need: 'what to do', options: [['move', 'Move it to another number'], ['split', 'Split it: part belongs to another number'], ...(job ? [] : [['gave_back', 'I gave it back to the client'] as const]), ...(p.from_bank ? [] : [['amount', 'Change the amount'] as const]), ['take_back', 'Take it back: the money did not come in']] },
        { k: 'to', label: 'It belongs to (to move or split it)', max: 40, placeholder: 'Job, invoice or quote' },
        { k: 'amount', label: p.from_bank ? 'Part that moves ($, only to split it)' : 'Right amount, or the part that moves ($)', type: 'money' },
        { k: 'reason', label: 'Why', max: 300, need: 'why' }, ANYWAY]} />
    </> : null}</>;
}
