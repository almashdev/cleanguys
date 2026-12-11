import { useState } from 'react';
import { Button, Card, H1, P } from '@almash/kit/native-app/ui';
import { Screen } from '../guide-scroll';
import type { AuthMethod } from '../slice';
import { Settings } from './Settings';
import type { Meta } from '../api';
import type { Role } from '../session';

/** The Account tab of the public portal: pick how to sign in, or (when signed in) the settings. */
export function AccountTab({ methods, roles, meta, onSignedIn, signOut }: { methods: AuthMethod[]; roles: Role[]; meta: Meta | null; onSignedIn: () => void; signOut: (r: Role) => void }) {
  const [pick, setPick] = useState<AuthMethod | null>(null);
  if (pick) return <><Screen scroll={false} pad={false}><pick.Component onDone={() => { setPick(null); onSignedIn(); }} /></Screen><Button kind="quiet" title="Back" onPress={() => setPick(null)} /></>;
  const left = methods.filter((m) => !roles.includes(m.role));
  return (
    <Screen>
      <H1>{roles.length ? 'Account' : 'Sign in'}</H1>
      {roles.map((r) => <Settings key={r} meta={meta} role={r} signOut={() => signOut(r)} />)}
      {left.map((m) => <Card key={m.role} onPress={() => setPick(m)}><P>{m.label}</P><P quiet>{m.blurb}</P></Card>)}
    </Screen>
  );
}
