import { useState } from 'react';
import { Button, Card, P } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { longDay } from '../../api/client';
import { money } from '../../api';
import { useGo } from '../../nav';
import { Loaded, Msg, cl, useAct, useLoad } from './parts';
import { TipChoices, type TipPick } from './TipChoices';
import { Title } from '../../ui/title';

/** The tip page from the job-done email and from the job page: 10, 15 or 20 percent of the price before tax, or your own amount. */
export function ClientTip({ token, from }: { token: string; from?: string }) {
  const go = useGo(); const s = useLoad(() => cl.tip(token), [token]); const act = useAct();
  const [tip, setTip] = useState<TipPick>({ tip_choice: '15', tip_amount: '' });
  return (
    <Loaded s={s}>{(t) => (
      <Screen>
        <Title>Tip your crew</Title>
        <P quiet>{`${t.first_name ? `Thanks, ${t.first_name}. ` : ''}${t.service}, job ${t.job_number}${t.date ? `, ${longDay(t.date)}` : ''}${t.crew ? `, done by ${t.crew}` : ''}`}</P>
        <Card>
          {t.tipped_cents > 0 ? <Msg m={{ ok: true, text: `Thank you: you tipped ${money(t.tipped_cents)} on this job.` }} /> : null}
          {!t.tip.on ? <P>Tips are not taken online right now. Thank you for thinking of the crew.</P>
            : !t.done ? <P>You can tip once the job is done. We email you the link when the crew finishes.</P>
            : <>
                <TipChoices choices={t.tip.choices} max={t.tip.max_cents} value={tip} onChange={setTip} />
                <P quiet>The tip goes to the people who did and sold your job. It is paid on the next page.</P>
                <Msg m={act.msg} />
                <Button title="Continue to pay the tip" busy={act.busy} onPress={() => act.run(() => cl.tipPay(token, tip, from === 'account' ? 'account' : 'link'), (d) => go('ClientPay', { token: d.pay_token }), () => '')} />
              </>}
        </Card>
      </Screen>
    )}</Loaded>
  );
}
