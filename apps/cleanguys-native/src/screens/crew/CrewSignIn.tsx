import { useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import { Button, Field, H1, Note, P } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { api } from '../../session';

/** Crew sign-in (/subcontractor/sign-in and /subcontractor/sign-in/[token]): we email a one-use link that opens this app; App.tsx finishes it with its token. */
export function CrewSignIn({ onDone: _ }: { onDone: () => void }) {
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
        <H1>Subcontractor sign-in</H1>
        <P quiet>Enter the email address on your company account. We send you a link that signs you in.</P>
        <Field label="Email address" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" inputMode="email" enterKeyHint="go" onSubmitEditing={go} />
        {err ? <Note kind="bad">{err}</Note> : null}
        {sent ? <Note kind="ok">{sent}</Note> : null}
        <Button title="Email me a sign-in link" onPress={go} busy={busy} />
      </Screen>
    </KeyboardAvoidingView>
  );
}
