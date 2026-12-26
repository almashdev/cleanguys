import { useState } from 'react';
import { Button, Field, Note, P, success } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import type { Answer } from '../../api';
import { saveToken, type Role } from '../../session';
import { Title } from '../../ui/title';

/** The sign-in of clients and of the fleet and investor portals: the email, then the one-use code that was sent to it (valid once, 15 or 30 minutes). */
export function CodeSignIn({ role, title, blurb, emailLabel, placeholder, begin, finish, onDone, other }: {
  role: Role; title: string; blurb: string; emailLabel: string; placeholder?: string;
  begin: (email: string) => Promise<Answer<{ message: string }>>; finish: (code: string) => Promise<Answer<{ token: string; refresh_token?: string }>>; onDone: () => void;
  /** another way in, offered under the first button */
  other?: { title: string; onPress: () => void };
}) {
  const [email, setEmail] = useState(''); const [code, setCode] = useState('');
  const [sent, setSent] = useState<string | null>(null); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  async function ask() {
    if (!email.trim()) { setErr(`Add your ${emailLabel.toLowerCase()}.`); return; }
    setBusy(true); setErr(null); const r = await begin(email.trim()); setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    setSent(r.data.message);
  }
  async function enter() {
    if (code.replace(/[\s-]/g, '').length < 16) { setErr('Type the 16 letters and numbers from the email.'); return; }
    setBusy(true); setErr(null); const r = await finish(code); setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    await saveToken(role, r.data.token, r.data.refresh_token); success(); onDone();
  }
  return (
    <Screen>
      <Title>{title}</Title>
      <P quiet>{blurb}</P>
      <Field label={emailLabel} value={email} onChangeText={setEmail} editable={!sent} placeholder={placeholder} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" autoCapitalize="none" inputMode="email" enterKeyHint="go" onSubmitEditing={ask} />
      {sent ? (
        <>
          <Note kind="ok">{sent}</Note>
          <Field label="Code from the email" value={code} onChangeText={setCode} autoCapitalize="characters" autoCorrect={false} autoComplete="one-time-code" textContentType="oneTimeCode" placeholder="ABCD-EFGH-JKMN-PQRS" enterKeyHint="go" onSubmitEditing={enter} />
          {err ? <Note kind="bad">{err}</Note> : null}
          <Button title="Sign in" onPress={enter} busy={busy} />
          <Button kind="quiet" title="Send a new code" onPress={() => { setSent(null); setCode(''); setErr(null); }} disabled={busy} />
        </>
      ) : (
        <>
          {err ? <Note kind="bad">{err}</Note> : null}
          <Button title="Email me a code" onPress={ask} busy={busy} />
          {other ? <Button kind="quiet" title={other.title} onPress={other.onPress} disabled={busy} /> : null}
        </>
      )}
    </Screen>
  );
}
