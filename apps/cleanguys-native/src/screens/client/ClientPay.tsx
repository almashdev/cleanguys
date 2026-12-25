import { Linking } from 'react-native';
import { Button, Card, H2, P } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { money } from '../../api';
import { Facts, Loaded, cl, useBack, useLoad } from './parts';
import { Title } from '../../ui/title';

/** The pay page. Cards are off on the site, so this shows the Interac e-Transfer steps, exactly as the website's pay page does. */
export function ClientPay({ token }: { token: string }) {
  const s = useLoad(() => cl.pay(token), [token]); const back = useBack();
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
            <Card><P>{`This payment link is no longer open. Start again from ${v.what === 'deposit' ? 'your quote' : gift ? 'the gift card page' : 'your invoice'}.`}</P><Button title="Go back" onPress={back} /></Card>
          ) : (
            <Card>
              <H2>Interac e-Transfer</H2>
              <P>{`Card payments are paused for a short while. Pay ${what} by Interac e-Transfer instead.`}</P>
              {v.etransfer ? <>{v.etransfer.steps.map((t, i) => <P key={i}>{`${i + 1}. ${t}`}</P>)}<Facts rows={[['Send to', v.etransfer.email], ['Message', v.etransfer.message], ['Amount', v.etransfer.amount]]} /></>
                : <><P>{`Write to ${v.support_email} with ${v.job_number ?? v.reference} and we will send you a way to pay. Nothing has been charged.`}</P><Button kind="quiet" title={`Write to ${v.support_email}`} onPress={() => Linking.openURL(`mailto:${v.support_email}`)} /></>}
              <Button kind="quiet" title="I have paid: check again" onPress={s.load} />
            </Card>
          )}
        </Screen>
      );
    }}</Loaded>
  );
}
