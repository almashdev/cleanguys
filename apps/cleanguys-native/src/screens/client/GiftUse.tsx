import { useState } from 'react';
import { Button, Card, Field, P } from '@almash/kit/native-app/ui';
import { Msg, cl, useAct } from './parts';

export const GIFT_CODE = { autoCapitalize: 'characters', autoComplete: 'off', autoCorrect: false, maxLength: 40, placeholder: 'GC-0000-0000-0000-0000' } as const;
/** "Have a gift card?" on a signed quote, a booked job's quote and an open invoice. */
export function GiftUse({ on, token, reload }: { on: 'quote' | 'invoice'; token: string; reload: () => Promise<void> }) {
  const act = useAct(); const [open, setOpen] = useState(false); const [code, setCode] = useState(''); const [amount, setAmount] = useState('');
  return (
    <Card>
      <Button kind="quiet" title="Have a gift card?" onPress={() => setOpen(!open)} />
      {open ? <>
        <Field label="Gift card code" value={code} onChangeText={setCode} {...GIFT_CODE} />
        <Field label="Amount to use" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" maxLength={12} />
        <P quiet>Leave the amount empty to use as much as it covers.</P>
        <Msg m={act.msg} />
        <Button title="Use my gift card" busy={act.busy} onPress={() => code.trim() ? act.run(() => cl.giftUse(on, token, code.trim(), amount), async () => { setCode(''); setAmount(''); await reload(); }) : act.say('Type the code from the gift card email.')} />
      </> : null}
    </Card>
  );
}
