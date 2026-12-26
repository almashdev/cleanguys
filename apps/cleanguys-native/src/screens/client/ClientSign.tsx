import { useState } from 'react';
import { Button, Card, Field, H2, P } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { useBack, Check, Choice, Loaded, Msg, cl, useAct, useLoad } from './parts';
import { SignaturePad, type Strokes } from './SignaturePad';
import { Title } from '../../ui/title';

/** Sign an agreement: read the text exactly as it will be signed, then draw (or type) your name and agree. Works signed out. */
export function ClientSign({ token, q }: { token: string; q?: string }) {
  const s = useLoad(() => cl.sign(token), [token]); const act = useAct(); const back = useBack();
  const [mode, setMode] = useState<'draw' | 'type'>('draw'); const [strokes, setStrokes] = useState<Strokes>([]); const [name, setName] = useState(''); const [consent, setConsent] = useState(false); const [done, setDone] = useState(false);
  return (
    <Loaded s={s}>{(f) => (
      <Screen>
        <Title>{f.title}</Title>
        <P quiet>{`For ${f.signer_name}. Read it through, then sign below.`}</P>
        <Card>
          {f.blocks.map((b, i) => b.t === 'h' ? <H2 key={i}>{b.text}</H2> : b.t === 'li' ? <P key={i}>{`• ${b.text}`}</P> : <P key={i}>{b.text}</P>)}
          <P quiet>Version {f.version}</P>
        </Card>
        {f.status === 'signed' || done ? <><Msg m={{ ok: true, text: 'This agreement is signed.' }} />{q ? <Button title="Back to your quote" onPress={back} /> : null}</>
          : f.status !== 'open' ? <><P>This signing link is no longer open. {q ? 'Start again from your quote.' : 'Start again from your quote email.'}</P>{q ? <Button title="Back to your quote" onPress={back} /> : null}</>
          : (
            <>
              <Choice label="How do you want to sign?" value={mode} options={[{ value: 'draw', label: 'Draw my signature' }, { value: 'type', label: 'Type my name only' }]} onChange={setMode} />
              {mode === 'draw' ? <SignaturePad strokes={strokes} onChange={setStrokes} /> : null}
              <Field label="Type your full name to sign" value={name} onChangeText={setName} autoComplete="name" textContentType="name" placeholder={f.signer_name} />
              <P quiet>Type it as {f.signer_name}.</P>
              <Check on={consent} onChange={setConsent}>{f.consent_text}</Check>
              <Msg m={act.msg} />
              <Button title="Sign the agreement" busy={act.busy} onPress={() => act.run(() => cl.signNow(token, { signed_name: name, consent, content: f.content_sha256, ...(mode === 'draw' ? { strokes } : {}) }), () => { setDone(true); if (q) back(); }, () => 'Thank you, the agreement is signed.')} />
            </>
          )}
      </Screen>
    )}</Loaded>
  );
}
