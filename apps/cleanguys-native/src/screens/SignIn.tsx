import { useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import { Button, Field, H1, Note, P, Screen, success } from '@almash/kit/native-app/ui';
import { api, saveClient } from '../session';
import type { AuthMethod } from '../slice';
import { cl } from './client/parts';
import type { Tokens } from '../api';

/** Client sign-in: email and password, or an emailed sign-in link (the website's sign-in), create an account, forgot password. */
type Mode = 'in' | 'link' | 'up' | 'forgot';
function ClientSignIn({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<Mode>('in');
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [ok, setOk] = useState<string | null>(null);
  const move = (m: Mode) => { setMode(m); setErr(null); setOk(null); };
  async function go() {
    const missing = [...(email.trim() ? [] : ['your email address']), ...(mode === 'in' || mode === 'up' ? (password ? [] : [mode === 'up' ? 'a password' : 'your password']) : [])];
    if (missing.length) { setErr(`Add ${missing.join(' and ')}.`); return; }
    setBusy(true); setErr(null); setOk(null);
    if (mode === 'in') {
      const r = await api.signIn(email.trim(), password); setBusy(false);
      if (!r.ok) { setErr(r.error); return; }
      await saveClient(r.data); success(); onDone(); return;
    }
    const r = mode === 'up' ? await cl.signUp(email.trim(), password) : mode === 'forgot' ? await cl.forgot(email.trim()) : await cl.emailLink(email.trim());
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    const d = r.data as { tokens?: Tokens | null; message: string };
    if (d.tokens) { await saveClient(d.tokens); success(); onDone(); return; }
    setOk(d.message);
  }
  const title = { in: 'Sign in to CleanGuys', link: 'Email me a sign-in link', up: 'Create your account', forgot: 'Reset your password' }[mode];
  const blurb = { in: 'Book a clean, follow your jobs and pay.', link: 'We email you a link. Open it to sign in, no password needed.', up: 'Make an account to follow your jobs and pay.', forgot: 'We email you a link to choose a new password.' }[mode];
  const label = { in: 'Sign in', link: 'Email me the link', up: 'Create account', forgot: 'Email me the reset link' }[mode];
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <H1>{title}</H1>
        <P quiet>{blurb}</P>
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" inputMode="email" enterKeyHint={mode === 'in' || mode === 'up' ? 'next' : 'go'} onSubmitEditing={mode === 'in' || mode === 'up' ? undefined : go} />
        {mode === 'in' || mode === 'up' ? <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'up' ? 'new-password' : 'current-password'} textContentType={mode === 'up' ? 'newPassword' : 'password'} enterKeyHint="go" onSubmitEditing={go} /> : null}
        {err ? <Note kind="bad">{err}</Note> : null}
        {ok ? <Note kind="ok">{ok}</Note> : null}
        <Button title={label} onPress={go} busy={busy} />
        {mode !== 'in' ? <Button kind="quiet" title="Back to sign in" onPress={() => move('in')} /> : (
          <>
            <Button kind="quiet" title="Email me a sign-in link" onPress={() => move('link')} />
            <Button kind="quiet" title="Forgot password" onPress={() => move('forgot')} />
            <Button kind="quiet" title="Create an account" onPress={() => move('up')} />
          </>
        )}
      </Screen>
    </KeyboardAvoidingView>
  );
}

/** Crew sign-in: we email a one-use link that opens this app (App.tsx finishes it). */
function CrewSignIn({ onDone: _ }: { onDone: () => void }) {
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
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <H1>Crew sign-in</H1>
        <P quiet>Subcontractor companies: we email you a one-use link that opens this app.</P>
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" inputMode="email" enterKeyHint="go" onSubmitEditing={go} />
        {err ? <Note kind="bad">{err}</Note> : null}
        {sent ? <Note kind="ok">{sent}</Note> : null}
        <Button title="Email me the link" onPress={go} busy={busy} />
      </Screen>
    </KeyboardAvoidingView>
  );
}

export const clientAuth: AuthMethod = { role: 'client', label: 'Client', blurb: 'Book a clean, follow your jobs and pay.', Component: ClientSignIn, probe: async () => (await api.me()).ok };
export const crewAuth: AuthMethod = { role: 'crew', label: 'Crew company', blurb: 'Subcontractors: jobs, offers and earnings.', Component: CrewSignIn, probe: async () => (await api.crewHome()).ok };
