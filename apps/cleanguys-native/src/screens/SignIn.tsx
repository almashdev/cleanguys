import { useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import { Button, Field, H1, Note, P, Screen, success } from '@almash/kit/native-app/ui';
import { api, saveClient } from '../session';
import type { AuthMethod } from '../slice';

/** Client sign-in: email and password. Account creation and password reset are native screens (the client slice). */
function ClientSignIn({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const missing = [...(email.trim() ? [] : ['your email address']), ...(password ? [] : ['your password'])];
  async function go() {
    if (missing.length) { setErr(`Add ${missing.join(' and ')}.`); return; }
    setBusy(true); setErr(null);
    const r = await api.signIn(email.trim(), password);
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    await saveClient(r.data); success(); onDone();
  }
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <H1>Sign in to CleanGuys</H1>
        <P quiet>Book a clean, follow your jobs and pay.</P>
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" inputMode="email" enterKeyHint="next" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" enterKeyHint="go" onSubmitEditing={go} />
        {err ? <Note kind="bad">{err}</Note> : null}
        <Button title="Sign in" onPress={go} busy={busy} />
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
