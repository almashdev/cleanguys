import { useState } from 'react';
import { Button, Field, Note, P, success } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { api, saveCrew } from '../../session';
import { Title } from '../../ui/title';

/** Crew sign-in (/subcontractor/sign-in and /subcontractor/sign-in/[token]): we email a one-use link that opens this app; App.tsx finishes it with its token. */
export function CrewSignIn({ onDone }: { onDone: () => void }) {
  const [byCode, setByCode] = useState(false);
  return byCode ? <ByCode onDone={onDone} back={() => setByCode(false)} /> : <ByEmail other={() => setByCode(true)} />;
}
/** A code from CleanGuys: how an app store's reviewer sees the crew pages, in a made-up company. */
function ByCode({ onDone, back }: { onDone: () => void; back: () => void }) {
  const [code, setCode] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  async function go() {
    if (!code.trim()) { setErr('Add the code.'); return; }
    setBusy(true); setErr(null); const r = await api.crewCode(code.trim()); setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    await saveCrew(r.data.token); success(); onDone();
  }
  return (
    <Screen>
      <Title>Sign in with a code</Title>
      <P quiet>Only for a code that CleanGuys gave you. It opens a made-up company to look around in. Photos you add there are not kept.</P>
      <Field label="Code" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} maxLength={20} enterKeyHint="go" onSubmitEditing={go} />
      {err ? <Note kind="bad">{err}</Note> : null}
      <Button title="Sign in" onPress={go} busy={busy} />
      <Button kind="quiet" title="Email me a sign-in link" onPress={back} disabled={busy} />
    </Screen>
  );
}
function ByEmail({ other }: { other: () => void }) {
  const [email, setEmail] = useState(''); const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null); const [sent, setSent] = useState<string | null>(null);
  async function go() {
    if (!email.trim()) { setErr('Add your email address.'); return; }
    setBusy(true); setErr(null); setSent(null);
    const r = await api.crewBegin(email.trim());
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    setSent(r.data.message);
  }
  return (
    <Screen>
      <Title>Subcontractor sign-in</Title>
      <P quiet>Enter the email address on your company account. We send you a link that signs you in.</P>
      <Field label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" inputMode="email" enterKeyHint="go" onSubmitEditing={go} />
      {err ? <Note kind="bad">{err}</Note> : null}
      {sent ? <Note kind="ok">{sent}</Note> : null}
      <Button title="Email me a sign-in link" onPress={go} busy={busy} />
      <Button kind="quiet" title="I have a code" onPress={other} disabled={busy} />
    </Screen>
  );
}
