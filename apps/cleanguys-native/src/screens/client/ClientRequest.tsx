import { useEffect, useState } from 'react';
import { Button, Card, Field, H1, H2 } from '@almash/kit/native-app/ui';
import type { QuoteOptions } from '../../api/client';
import { useGo } from '../../nav';
import { EstimateBox, PropertyFields, Sent, ServiceTiles, sendPhotos, useWork } from '../quote/work';
import { Form, Loaded, Msg, cl, useAct, useLoad } from './parts';
import { GuideTarget } from '../../guide-target';

/** Ask for a quote from the account: the work and the property, with the client's own address filled in. */
export function ClientRequest() {
  const opts = useLoad(cl.quoteOptions);
  return <Loaded s={opts}>{(opt) => <Ask opt={opt} />}</Loaded>;
}
function Ask({ opt }: { opt: QuoteOptions }) {
  const acct = useLoad(cl.account); const act = useAct(); const go = useGo(); const w = useWork(opt); const { work, set } = w;
  const [notes, setNotes] = useState(''); const [done, setDone] = useState<{ number?: string; token?: string; message: string } | null>(null); const [pics, setPics] = useState({ count: 0, left: 0, failed: '' });
  const mine = acct.data?.customer;
  useEffect(() => { if (mine) set({ address: work.address || mine.address || '', city: work.city || mine.city || '' }); }, [mine]); // eslint-disable-line react-hooks/exhaustive-deps
  async function send() {
    if (!work.services.length || !work.address.trim()) return act.say('Choose a service and write the address.');
    const count = w.photos.length;
    await act.run(() => cl.accountRequest({ ...w.body, notes }), async (d) => {
      setPics({ count: d.token ? count : 0, left: count, failed: '' }); setDone(d);
      // a sent request empties the choices, so a second press cannot send it twice
      const photos = w.photos; set({ services: [], details: {}, preferred_date: '', access_notes: '' }); w.setPhotos([]); setNotes('');
      if (d.token && count) { const failed = await sendPhotos(d.token, photos, (left) => setPics((x) => ({ ...x, left }))); setPics({ count, left: 0, failed }); }
    }, () => '');
  }
  return (
    <Form>
      <H1>Ask for a quote</H1>
      {done ? <Sent title="Thanks for your request" message={done.message} number={done.number} photos={pics}>{done.token ? <Button kind="quiet" title="See your request" onPress={() => go('MyRequest', { token: done.token! })} /> : null}</Sent> : null}
      <Card><H2>What do you need done?</H2><ServiceTiles w={w} opt={opt} /></Card>
      <Card>
        <H2>Tell us about the property</H2>
        <PropertyFields w={w} opt={opt}><GuideTarget name="client-request-notes" value={notes}><Field label="Notes (optional)" value={notes} onChangeText={setNotes} multiline maxLength={2000} placeholder="Anything we should know about the work." /></GuideTarget></PropertyFields>
      </Card>
      <EstimateBox w={w} />
      <Msg m={act.msg} />
      <GuideTarget name="client-request-send"><Button title="Send my request" onPress={send} busy={act.busy} /></GuideTarget>
    </Form>
  );
}
