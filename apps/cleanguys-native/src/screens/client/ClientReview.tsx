import { useEffect, useState } from 'react';
import { Linking } from 'react-native';
import { Button, Card, Field, H1, P } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { Choice, Loaded, Msg, cl, useAct, useLoad } from './parts';

/** The page behind the "how did we do" email: one to five stars and a note. Saving again changes the review. */
export function ClientReview({ token }: { token: string }) {
  const s = useLoad(() => cl.review(token), [token]); const act = useAct();
  const [stars, setStars] = useState(0); const [note, setNote] = useState('');
  useEffect(() => { if (s.data) { setStars(s.data.stars ?? 0); setNote(s.data.note ?? ''); } }, [s.data]);
  return (
    <Loaded s={s}>{(v) => (
      <Screen>
        <H1>How did we do?</H1>
        <P quiet>{`${v.service}, job ${v.job_number}${v.crew ? `, done by ${v.crew}` : ''}.`}</P>
        <Card>
          {!v.done ? <P>You can review the job once it is done.</P> : (
            <>
              <Choice label="Your rating" value={String(stars)} options={[1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${n} ${n === 1 ? 'star' : 'stars'}` }))} onChange={(x) => setStars(Number(x))} />
              <Field label="What should we know? (optional)" value={note} onChangeText={setNote} multiline maxLength={1000} />
              <Msg m={act.msg} />
              <Button title={v.stars ? 'Change my review' : 'Send my review'} busy={act.busy} onPress={() => stars ? act.run(() => cl.reviewSave(token, stars, note), s.load) : act.say('Choose from 1 to 5 stars.')} />
            </>
          )}
          {v.stars && v.stars >= 4 && v.google_url ? <><P>Glad it went well. It helps a lot if you also share it on Google.</P><Button kind="quiet" title="Share it on Google" onPress={() => Linking.openURL(v.google_url!)} /></> : null}
        </Card>
      </Screen>
    )}</Loaded>
  );
}
