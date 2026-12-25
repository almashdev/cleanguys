import { Linking } from 'react-native';
import { Button, Card, H2, P } from '@almash/kit/native-app/ui';
import { longDay, type Owed } from '../../api/client';
import { money } from '../../api';
import { useGo } from '../../nav';

/** One open amount with its own way to pay: the same rows and words as Still to pay on the website. */
export function OwedCard({ r }: { r: Owed }) {
  const go = useGo();
  // a partner company's client pays on that company's own site
  const press = () => { if (r.href?.startsWith('http')) void Linking.openURL(r.href); else go(r.kind === 'quote' ? 'ClientQuote' : 'ClientInvoice', { token: r.token }); };
  return (
    <Card>
      <H2>{`${money(r.cents)}, ${r.title}`}</H2>
      {r.note ? <P quiet>{r.note}</P> : null}
      {r.dueOn ? <P>{r.overdue ? `Overdue since ${longDay(r.dueOn)}` : `Due ${longDay(r.dueOn)}`}</P> : null}
      {r.how ? <P>{r.how}</P> : null}
      <Button kind={r.how ? 'quiet' : undefined} title={r.how ? (r.kind === 'quote' ? 'Open the quote' : 'Open the invoice') : `Pay ${money(r.cents)}`} onPress={press} />
    </Card>
  );
}
