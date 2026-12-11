import { useEffect, useState } from 'react';
import { Button, Card, Field, H1, P } from '@almash/kit/native-app/ui';
import { isDay } from '../../api/client';
import { Choice, Form, Msg, cl, useAct, useLoad } from './parts';
import { GuideTarget } from '../../guide-target';

/** Ask for a quote from the account: the website's form (service, address, city, day, notes), with the client's own details filled in. */
export function ClientRequest() {
  const opts = useLoad(cl.quoteOptions); const acct = useLoad(cl.account); const act = useAct();
  const [f, setF] = useState({ service: '', address: '', city: '', preferred_date: '', notes: '' }); const [done, setDone] = useState(false);
  useEffect(() => { if (acct.data?.customer) setF((x) => ({ ...x, address: x.address || acct.data?.customer?.address || '', city: x.city || acct.data?.customer?.city || '' })); }, [acct.data]);
  const set = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  async function send() {
    if (!f.service || !f.address.trim()) return act.say('Please fill in service type and address.');
    if (f.preferred_date && !isDay(f.preferred_date)) return act.say('Write the day as year-month-day, like 2026-12-04, or leave it empty.');
    await act.run(() => cl.accountRequest(f), () => setDone(true), () => 'Thanks. We got your request and will send your quote by email within one business day.');
  }
  return (
    <Form>
      <H1>Ask for a quote</H1>
      <Card>
        <Choice label="Service type" value={f.service} options={(opts.data?.services ?? []).map((s) => ({ value: s.slug, label: s.name }))} onChange={set('service')} />
        <Field label="Service address" value={f.address} onChangeText={set('address')} placeholder="123 Main St" autoComplete="street-address" textContentType="streetAddressLine1" />
        <Field label="City" value={f.city} onChangeText={set('city')} placeholder="Toronto" textContentType="addressCity" />
        <Field label="Preferred date (optional, 2026-12-04)" value={f.preferred_date} onChangeText={set('preferred_date')} keyboardType="numbers-and-punctuation" />
        <GuideTarget name="client-request-notes" value={f.notes}><Field label="Notes (optional)" value={f.notes} onChangeText={set('notes')} multiline placeholder="Any specific instructions or details..." /></GuideTarget>
      </Card>
      <Msg m={act.msg} />
      {done ? <P quiet>You can follow it on the Home tab.</P> : null}
      <GuideTarget name="client-request-send"><Button title="Submit request" onPress={send} busy={act.busy} disabled={!opts.data} /></GuideTarget>
    </Form>
  );
}
