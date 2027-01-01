import { useEffect, useState } from 'react';
import { Button, Card, Field, H2 } from '@almash/kit/native-app/ui';
import type { QuoteOptions } from '../../api/client';
import { useGo } from '../../nav';
import { EstimateBox, hasExtra, PropertyFields, Sent, ServiceTiles, sendPhotos, useWork } from '../quote/work';
import { Form, Loaded, Msg, cl, useAct, useLoad } from './parts';
import { GuideTarget } from '../../guide-target';
import { Title } from '../../ui/title';

/** Ask for a quote from the account: the work and the property, with the client's own address filled in. */
export function ClientRequest() {
  const opts = useLoad(cl.quoteOptions);
  return <Loaded s={opts}>{(opt) => <Ask opt={opt} />}</Loaded>;
}
function Ask({ opt }: { opt: QuoteOptions }) {
  const acct = useLoad(cl.account); const act = useAct(); const go = useGo(); const w = useWork(opt); const { work, set } = w;
  const [notes, setNotes] = useState(''); const [done, setDone] = useState<{ number?: string; token?: string; message: string; quote?: { token?: string } | null } | null>(null); const [count, setCount] = useState(0);
  const mine = acct.data?.customer;
  useEffect(() => { if (mine) set({ address: work.address || mine.address || '', city: work.city || mine.city || '' }); }, [mine]); // eslint-disable-line react-hooks/exhaustive-deps
  async function send() {
    if (!work.services.length || !work.address.trim()) return act.say('Choose a service and write the address.');
    await act.run(() => cl.accountRequest({ ...w.body, notes }), async (d) => {
      if (d.token) { sendPhotos(d.token, w.photos); setCount(w.photos.length); }
      setDone(d);
      if (d.quote?.token) go('ClientQuote', { token: d.quote.token });
      // a sent request empties the choices, so a second press cannot send it twice
      set({ services: [], details: {}, preferred_date: '', access_notes: '' }); w.setPhotos([]); setNotes('');
    }, () => '');
  }
  // the answer stands alone: under it the empty form looked as if nothing had been sent
  if (done) return (
    <Form>
      <Title>Ask for a quote</Title>
      <Sent title={done.quote?.token ? 'One step left' : 'Thanks for your request'} message={done.message} number={done.number} token={done.token} count={count}>{done.quote?.token ? <Button title="Pick my day and book" onPress={() => go('ClientQuote', { token: done.quote!.token! })} /> : null}{done.token ? <Button kind={done.quote?.token ? 'quiet' : undefined} title="See your request" onPress={() => go('MyRequest', { token: done.token! })} /> : null}</Sent>
      <Button kind="quiet" title="Ask for another quote" onPress={() => setDone(null)} />
    </Form>
  );
  return (
    <Form>
      <Title>Ask for a quote</Title>
      <Card><H2>What do you need done?</H2><ServiceTiles w={w} opt={opt} /></Card>
      <Card>
        <H2>Tell us about the property</H2>
        <PropertyFields w={w} opt={opt}><GuideTarget name="client-request-notes" value={notes}><Field label="Notes (optional)" value={notes} onChangeText={setNotes} multiline maxLength={2000} placeholder="Anything we should know about the work." /></GuideTarget></PropertyFields>
      </Card>
      <EstimateBox w={w} extra={hasExtra(notes)} />
      <Msg m={act.msg} />
      <GuideTarget name="client-request-send"><Button title={w.estimate?.set && !hasExtra(notes) ? 'Continue to booking' : 'Send my request'} onPress={send} busy={act.busy} /></GuideTarget>
    </Form>
  );
}
