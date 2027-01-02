import { useState } from 'react';
import { Button, Card, Field, H2, P } from '@almash/kit/native-app/ui';
import type { CallView } from '../../api/client';
import { CallTimes } from '../../ui/call-times';
import { useGo } from '../../nav';
import { Form, Loaded, Msg, cl, useAct, useLoad } from './parts';
import { Title } from '../../ui/title';

function Pick({ c, token, label, done }: { c: CallView; token: string; label: string; done: () => void }) {
  const act = useAct(); const [f, setF] = useState({ at: '', phone: '', topic: '' });
  const send = () => (!f.at ? act.say('Choose a time.') : !c.call && !c.phone_end && !f.phone.trim() ? act.say('Write the phone number we call, with the area code.') : act.run(() => cl.callBook(token, f), done));
  return (
    <>
      <CallTimes days={c.days} value={f.at} onChange={(at) => setF((x) => ({ ...x, at }))} />
      <Field label={c.call ? `Another phone number (we call the one that ends in ${c.call.phone_end})` : c.phone_end ? `Phone number (empty: we call the one that ends in ${c.phone_end})` : 'Phone number we call'} value={f.phone} onChangeText={(phone) => setF((x) => ({ ...x, phone }))} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" maxLength={30} />
      {c.call ? null : <Field label="What is it about? (optional)" value={f.topic} onChangeText={(topic) => setF((x) => ({ ...x, topic }))} multiline maxLength={500} />}
      <Msg m={act.msg} />
      <Button title={label} busy={act.busy} onPress={send} />
    </>
  );
}
/** Book, move or cancel a call by its private link (the website's /call/<token>). Works signed out. */
export function CallBook({ token }: { token: string }) {
  const go = useGo(); const s = useLoad(() => cl.call(token), [token]); const off = useAct();
  return (
    <Loaded s={s}>{(c) => {
      const started = c.call ? new Date(c.call.at).getTime() <= Date.now() : false;
      const contact = <Button kind="quiet" title="Contact CleanGuys" onPress={() => go('Contact')} />;
      return (
        <Form>
          <Title>{c.call ? 'Your call' : 'Book a call'}</Title>
          <P quiet>{`${c.first_name ? `Hi ${c.first_name}. ` : ''}${c.call ? 'We call you, you do not need to do anything.' : `Choose a time and we call you. It takes about ${c.minutes} minutes.`}`}</P>
          {c.call ? <Card><H2>{c.call.when}</H2><P>{`${c.call.with ? `${c.call.with} calls` : 'We call'} the number that ends in ${c.call.phone_end}. About ${c.call.minutes} minutes.`}</P>{started ? <><P>It is time for your call. Did we miss each other?</P>{contact}</> : null}</Card> : null}
          {!c.call && !c.open ? <Card><P>Calls cannot be booked here right now.</P>{contact}</Card> : null}
          {!started && c.open && (c.days.length || !c.call) ? <Card key={c.call?.at ?? 'new'}>{c.call ? <H2>Choose another time</H2> : null}{c.days.length ? <Pick c={c} token={token} label={c.call ? 'Move the call' : 'Book the call'} done={s.load} /> : <><P>No time is available in the next days.</P>{contact}</>}</Card> : null}
          {c.call && !started ? <Card><H2>Cancel the call</H2><P>You can book another one later with the same link.</P><Button kind="quiet" title="Cancel the call" busy={off.busy} onPress={() => off.run(() => cl.callCancel(token), s.load)} /></Card> : null}
          <Msg m={off.msg} />
        </Form>
      );
    }}</Loaded>
  );
}
