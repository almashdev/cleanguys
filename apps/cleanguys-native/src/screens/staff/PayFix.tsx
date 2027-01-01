import { useState } from 'react';
import { Button, P } from '@almash/kit/native-app/ui';
import { dollars } from '../../api/staff';
import { ActForm, when, type F } from './parts';

// A payment by hand, put right (the site's Put it right and The e-Transfer did not work forms), on a job and on Payments.
export const METHODS = [['etransfer', 'E-transfer'], ['cash', 'Cash'], ['cheque', 'Cheque'], ['bank', 'Bank transfer'], ['other', 'Other']] as const;
export const ANYWAY: F = { k: 'anyway', label: 'Record it anyway', type: 'switch' };
export interface FixPay { id: string; reference: string; amount_cents: number; created_at: string; from_bank?: boolean; can_fix?: boolean }

export function NoTransfer({ hidden, onDone }: { hidden: Record<string, string>; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  return <><Button kind="quiet" title="The e-Transfer did not work" onPress={() => setOpen(!open)} />
    {open ? <ActForm name="declineETransfer" label="Tell the client" kind="quiet" hidden={hidden} onDone={onDone} fields={[{ k: 'reason', label: 'What went wrong (the client reads it)', max: 300, need: 'what went wrong' }]} /> : null}</>;
}

export function FixPayment({ job, payments, onDone }: { job: string; payments: FixPay[]; onDone: () => void }) {
  const [id, setId] = useState('');
  return <>{payments.map((p) => <ViewOne key={p.id} p={p} job={job} open={id === p.id} toggle={() => setId(id === p.id ? '' : p.id)} onDone={onDone} />)}</>;
}
function ViewOne({ p, job, open, toggle, onDone }: { p: FixPay; job: string; open: boolean; toggle: () => void; onDone: () => void }) {
  return <><Button kind="quiet" title={`Put right: ${dollars(p.amount_cents)}, ${when(p.created_at)}`} onPress={toggle} />
    {open ? <>
      <P quiet>No money moves. The payment stays in the history, and the client gets one email.</P>
      <ActForm name="fixPayment" label="Put it right" kind="quiet" hidden={{ job_id: job, payment_id: p.id }} onDone={onDone} fields={[
        { k: 'do', label: 'What to do', type: 'select', need: 'what to do', options: [['move', 'Move it to another number'], ...(p.from_bank ? [] : [['amount', 'Change the amount'] as const]), ['take_back', 'Take it back: the money did not come in']] },
        { k: 'to', label: 'It belongs to (only to move it)', max: 40, placeholder: 'Job, invoice or quote' },
        ...(p.from_bank ? [] : [{ k: 'amount', label: 'Right amount ($, only to change it)', type: 'money' } as F]),
        { k: 'reason', label: 'Why', max: 300, need: 'why' }, ANYWAY]} />
    </> : null}</>;
}
