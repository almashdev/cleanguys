import { useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform } from 'react-native';
import { Button, Field, H1, Note, P, Screen, success } from '../ui';
import { api, saveClient } from '../session';

/** One sign-in screen for both kinds of person: clients use their password, crew companies get an email link. */
export function SignIn({ onDone, site }: { onDone: () => void; site: string }) {
  const [mode, setMode] = useState<'client' | 'crew'>('client');
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [sent, setSent] = useState<string | null>(null);
  const missing = [...(email.trim() ? [] : ['your email address']), ...(mode === 'client' && !password ? ['your password'] : [])];
  async function go() {
    if (missing.length) { setErr(`Add ${missing.join(' and ')}.`); return; }
    setBusy(true); setErr(null); setSent(null);
    if (mode === 'client') {
      const r = await api.signIn(email.trim(), password);
      setBusy(false);
      if (!r.ok) { setErr(r.error); return; }
      await saveClient(r.data); success(); onDone();
    } else {
      const r = await api.crewBegin(email.trim());
      setBusy(false);
      if (!r.ok) { setErr(r.error); return; }
      setSent(r.data.message);
    }
  }
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <H1>{mode === 'client' ? 'Sign in to CleanGuys' : 'Crew sign-in'}</H1>
        <P quiet>{mode === 'client' ? 'Book a clean, follow your jobs and pay.' : 'Subcontractor companies: we email you a one-use link that opens this app.'}</P>
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" inputMode="email" enterKeyHint={mode === 'client' ? 'next' : 'go'} />
        {mode === 'client' ? <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" enterKeyHint="go" onSubmitEditing={go} /> : null}
        {err ? <Note kind="bad">{err}</Note> : null}
        {sent ? <Note kind="ok">{sent}</Note> : null}
        <Button title={mode === 'client' ? 'Sign in' : 'Email me the link'} onPress={go} busy={busy} />
        {mode === 'client' ? <Button kind="quiet" title="Forgot password or new to CleanGuys" onPress={() => Linking.openURL(`${site}/account/login`)} /> : null}
        <Button kind="quiet" title={mode === 'client' ? 'I am a crew company' : 'I am a client'} onPress={() => { setMode(mode === 'client' ? 'crew' : 'client'); setErr(null); setSent(null); }} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
