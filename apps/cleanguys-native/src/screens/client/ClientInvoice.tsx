import { useState } from 'react';

import { Button, Card, P } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { dateTo, longDay, toPay } from '../../api/client';
import { money } from '../../api';
import { useGo } from '../../nav';
import { Facts, Loaded, Msg, cl, useAct, useLoad } from './parts';
import { GiftUse } from './GiftUse';
import { TipChoices, type TipPick } from './TipChoices';
import { Title } from '../../ui/title';

/** Your invoice by its private link: every line, what is paid and what is left, then the way to pay. Works signed out. */
export function ClientInvoice({ token }: { token: string }) {
  const go = useGo(); const s = useLoad(() => cl.invoice(token), [token]); const act = useAct();
  const [tip, setTip] = useState<TipPick>({ tip_choice: '0', tip_amount: '' });
  return (
    <Loaded s={s}>{(i) => {
      const open = i.status !== 'paid' && i.status !== 'void';
      const rows: Array<[string, string]> = [
        ...(i.kind === 'final' ? i.lines.map((l) => [l.label, money(l.total_cents)] as [string, string]) : []),
        ...i.charges.map((c) => [`${c.label} (with HST)`, money(c.amount_cents + c.tax_cents)] as [string, string]),
        ['Job total with HST', money(i.money.total_cents)], ['Paid so far', money(i.money.paid_cents)], ['This invoice', money(i.amount_cents)], ...(i.gift_cents ? [['Paid by gift card', money(i.gift_cents)] as [string, string]] : [])
      ];
      return (
        <Screen>
          <Title>{`Invoice ${i.number}`}</Title>
          <P quiet>{`${i.first_name ? `Thanks, ${i.first_name}. ` : ''}${i.service}${i.job_number ? `, job ${i.job_number}` : ''}${i.date ? `, ${longDay(i.date)}` : ''}.`}</P>
          <Card><Facts rows={rows} />{i.due_date && open ? <P quiet>Due {longDay(i.due_date)}.</P> : null}</Card>
          {i.status === 'paid' ? <Msg m={{ ok: true, text: `Paid${i.paid_at ? ` on ${dateTo(i.paid_at)}` : ''}. Thank you for choosing CleanGuys.` }} />
            : i.status === 'void' ? <P>This invoice was cancelled. Nothing is owed on it.</P>
            : <Card>
                {i.tip?.on ? <TipChoices choices={i.tip.choices} max={i.tip.max_cents} none value={tip} onChange={setTip} /> : null}
                <Msg m={act.msg} />
                <Button title={`Pay ${money(toPay(i.amount_cents, i.gift_cents))}`} busy={act.busy} onPress={() => act.run(() => cl.invoicePay(token, tip), (d) => go('ClientPay', { token: d.pay_token }), () => '')} />
              </Card>}
          {i.gift_ok ? <GiftUse on="invoice" token={token} reload={s.load} /> : null}
          {open ? <P quiet>Prefer e-transfer or a cheque? Reply to the invoice email and we will send the details.</P> : null}
          <P>Questions about this invoice? Reply to the invoice email.</P>
        </Screen>
      );
    }}</Loaded>
  );
}
