import { useState } from 'react';
import { Button, Field, Note, P, success } from '@almash/kit/native-app/ui';
import { Screen } from '../guide-scroll';
import { api, saveClient } from '../session';
import { visitorId } from '../local';
import { stillIn, type AuthMethod } from '../slice';
import { cl } from './client/parts';
import { CodeSignIn } from './partners/CodeSignIn';
import { CrewSignIn } from './crew/CrewSignIn';
import { Title } from '../ui/title';

/** Client sign-in: a one-use code by email, as the website emails a link. An account that has a password can use it. */
function ClientSignIn({ onDone }: { onDone: () => void }) {
  const [byPassword, setByPassword] = useState(false);
  if (byPassword) return <PasswordSignIn onDone={onDone} back={() => setByPassword(false)} />;
  return <CodeSignIn role="client" title="Sign in to CleanGuys" blurb="Book a clean, follow your jobs and pay. Use the email address you gave us: we send you a code. New here? Your account is made with the first code."
    emailLabel="Email" begin={cl.emailCode} finish={async (code) => cl.emailCodeFinish(code, await visitorId())} onDone={onDone} other={{ title: 'Use a password', onPress: () => setByPassword(true) }} />;
}
function PasswordSignIn({ onDone, back }: { onDone: () => void; back: () => void }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  async function go() {
    const missing = [...(email.trim() ? [] : ['your email address']), ...(password ? [] : ['your password'])];
    if (missing.length) { setErr(`Add ${missing.join(' and ')}.`); return; }
    setBusy(true); setErr(null); const r = await api.signIn(email.trim(), password, await visitorId()); setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    await saveClient(r.data); success(); onDone();
  }
  return (
    <Screen>
      <Title>Sign in with a password</Title>
      <P quiet>Only for an account that has a password. No password? Get a code by email.</P>
      <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" inputMode="email" enterKeyHint="next" />
      <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" enterKeyHint="go" onSubmitEditing={go} />
      {err ? <Note kind="bad">{err}</Note> : null}
      <Button title="Sign in" onPress={go} busy={busy} />
      <Button kind="quiet" title="Email me a code" onPress={back} disabled={busy} />
    </Screen>
  );
}

export const clientAuth: AuthMethod = { role: 'client', label: 'Client', blurb: 'Book a clean, follow your jobs and pay.', Component: ClientSignIn, probe: async () => stillIn(await api.me()) };
export const crewAuth: AuthMethod = { role: 'crew', label: 'Crew company', blurb: 'Subcontractors: jobs, offers and earnings.', Component: CrewSignIn, probe: async () => stillIn(await api.crewHome()) };
