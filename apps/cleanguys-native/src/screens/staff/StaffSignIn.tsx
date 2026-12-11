import { useState } from 'react';
import { KeyboardAvoidingView, Platform } from 'react-native';
import * as Device from 'expo-device';
import { Button, Field, H1, Note, P, success } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { saveFunctions, saveToken } from '../../session';
import { forgetMe, staff } from './parts';

// The site's /sign-in for staff: the Almash account with its second step (2FA), never a password alone. Step one sends
// the email and password to the hub; step two sends the code, and the server checks the hub's signed answer before this
// phone gets its own staff token (kept in the Keychain or Keystore).
export function StaffSignIn({ onDone }: { onDone: () => void }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState(''); const [code, setCode] = useState('');
  const [flow, setFlow] = useState<{ flow: string; second_step: string } | null>(null);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [enrol, setEnrol] = useState<string | null>(null);
  const [recovery, setRecovery] = useState(false);
  async function first() {
    const need = [...(email.trim() ? [] : ['your email address']), ...(password ? [] : ['your password'])];
    if (need.length) { setErr(`Add ${need.join(' and ')}.`); return; }
    setBusy(true); setErr(null); setEnrol(null);
    const r = await staff.begin(email.trim(), password);
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    // no authenticator on the account yet: a step to do on the web first, shown as a message
    if ('enrol' in r.data) { setEnrol(r.data.enrol); return; }
    setPassword(''); setFlow(r.data);
  }
  async function second() {
    if (!flow) return;
    if (!code.trim()) { setErr('Add the code from your second step.'); return; }
    setBusy(true); setErr(null);
    const r = await staff.finish(flow.flow, code.trim(), Device.modelName ?? 'Phone');
    setBusy(false);
    // a wrong or used code keeps the sign-in for another try; `auth` (too many codes, ended, no access) starts again
    if (!r.ok) { setErr(r.error); setCode(''); if (r.code === 'auth') setFlow(null); return; }
    await saveToken('staff', r.data.token); await saveFunctions(r.data.functions); forgetMe(); success(); onDone();
  }
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <H1>Sign in</H1>
        <P quiet>Staff sign in with their Almash account and a second step.</P>
        {flow ? (
          <>
            <P>{flow.second_step}</P>
            <Field label={recovery ? 'Recovery code' : 'Code'} value={code} onChangeText={setCode} keyboardType={recovery ? 'default' : 'number-pad'} autoCapitalize="none" autoComplete={recovery ? 'off' : 'one-time-code'} textContentType={recovery ? 'none' : 'oneTimeCode'} enterKeyHint="go" onSubmitEditing={second} maxLength={64} />
            {err ? <Note kind="bad">{err}</Note> : null}
            <Button title="Sign in" onPress={second} busy={busy} />
            <Button kind="quiet" title={recovery ? 'Use the code from my app' : 'Use a recovery code'} onPress={() => { setRecovery(!recovery); setCode(''); }} />
            <Button kind="quiet" title="Start again" onPress={() => { setFlow(null); setCode(''); setErr(null); setRecovery(false); }} />
          </>
        ) : (
          <>
            <Field label="Almash email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" inputMode="email" enterKeyHint="next" />
            <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="current-password" textContentType="password" enterKeyHint="go" onSubmitEditing={first} />
            {enrol ? <Note kind="warn">{enrol}</Note> : null}
            {err ? <Note kind="bad">{err}</Note> : null}
            <Button title="Staff: sign in with Almash" onPress={first} busy={busy} />
          </>
        )}
        <P quiet>Clients and subcontractors use the email on their CleanGuys account: pick Client or Crew company on the Sign in tab.</P>
      </Screen>
    </KeyboardAvoidingView>
  );
}
