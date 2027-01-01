import { Linking } from 'react-native';
import { Button, Card, H2, P } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { money } from '../../api';
import { apiBase } from '../../session';
import { Facts, Loaded, Msg, cl, useAct, useBack, useLoad } from './parts';
import { Title } from '../../ui/title';

/** The pay page: the Interac e-Transfer steps, exactly as the website's pay page shows them. A card is typed on the website only. */
export function ClientPay({ token }: { token: string }) {
  const s = useLoad(() => cl.pay(token), [token]); const back = useBack(); const act = useAct();
  return (
    <Loaded s={s}>{(v) => {
      const total = money(v.amount_cents); const gift = v.what === 'gift'; const what = v.what === 'deposit' ? 'your deposit' : v.what === 'tip' ? 'your tip' : gift ? 'for your gift card' : 'your invoice';
      return (
        <Screen>
          <Title>{v.status === 'paid' ? 'Thank you, it is paid' : v.what === 'deposit' ? 'Pay your deposit' : v.what === 'tip' ? 'Pay your tip' : gift ? 'Pay for your gift card' : 'Pay your invoice'}</Title>
          <P quiet>{`${v.reason ?? v.reference}: ${total}`}</P>
          {v.status === 'paid' ? (
            <Card>
              <P>{`Paid: ${total}. Your receipt is on its way by email.`}</P>
              <P>{v.what === 'deposit' ? 'Your job is booked. We email you the crew and the arrival window before the day.' : v.what === 'tip' ? 'Thank you. Your tip goes to the people who did your job.' : gift ? 'The gift card goes to them by email on the day you chose.' : 'Thank you for choosing CleanGuys.'}</P>
              <Button title={v.what === 'deposit' ? 'See your booking' : v.what === 'tip' ? 'Back to the tip page' : gift ? 'Back to gift cards' : 'See your invoice'} onPress={back} />
            </Card>
          ) : v.status !== 'open' ? (
            <Card><P>{v.what === 'deposit' || v.what === 'invoice' ? `This payment link is closed: it was replaced by a newer one, the amount changed, or its two hours are over. Nothing was taken with it. ${v.what === 'deposit' ? 'Your quote' : 'Your invoice'} shows what is due now.` : `This payment link is no longer open. Start again from ${gift ? 'the gift card page' : 'the tip page'}.`}</P><Button title={v.what === 'deposit' ? 'Open your quote' : v.what === 'invoice' ? 'Open your invoice' : 'Go back'} onPress={back} /></Card>
          ) : (
            <Card>
              <H2>Interac e-Transfer</H2>
              {v.cards_off ? <P>{`Card payments are paused for a short while. Pay ${what} by Interac e-Transfer instead.`}</P> : <Button title={`Pay ${total} by card on our website`} onPress={() => Linking.openURL(`${new URL(apiBase).origin}/pay/${token}`)} />}
              {v.etransfer ? <>{v.etransfer.steps.map((t, i) => <P key={i}>{`${i + 1}. ${t}`}</P>)}<Facts rows={[['Send to', v.etransfer.email], ['Message', v.etransfer.message], ['Amount', v.etransfer.amount]]} /></>
                : <><P>{`Write to ${v.support_email} with ${v.job_number ?? v.reference} and we will send you a way to pay. Nothing has been charged.`}</P><Button kind="quiet" title={`Write to ${v.support_email}`} onPress={() => Linking.openURL(`mailto:${v.support_email}`)} /></>}
              {v.what !== 'deposit' && v.what !== 'invoice' ? <Button kind="quiet" title="I have paid: check again" onPress={s.load} />
                : v.told ? <P>You told us it is sent. We check the bank and email you a receipt. There is nothing more to do.</P>
                : !v.etransfer ? null : <><Msg m={act.msg} /><Button title="I sent the e-Transfer" busy={act.busy} onPress={() => act.run(() => cl.paySent(token), s.load)} /></>}
            </Card>
          )}
        </Screen>
      );
    }}</Loaded>
  );
}
