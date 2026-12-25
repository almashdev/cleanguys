import { useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { Button, Card, H2, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { useSession } from '../app-session';
import { Screen } from '../guide-scroll';
import type { IconName } from '../menu';
import { useGo } from '../nav';
import type { AuthMethod } from '../slice';
import { allAuth } from '../slices';
import { LinkRow, Lined } from '../ui/rows';
import { clientAuth, crewAuth } from './SignIn';
import { Title } from '../ui/title';

/** Every way to sign in (a function: the slices load this file while they build their list). */
export const signIns = (): AuthMethod[] => [clientAuth, crewAuth, ...allAuth];
const ICON: Record<string, IconName> = { client: 'home', crew: 'crew', fleet: 'jobs', investor: 'chart', staff: 'shield' };

/** Sign in: a client first (most people), then the people who work with CleanGuys. A signed-in phone lists what it holds. */
export function AccountTab() {
  const { roles, refresh } = useSession(); const go = useGo(); const nav = useNavigation();
  const [pick, setPick] = useState<AuthMethod | null>(null);
  if (pick) {
    const done = async () => { setPick(null); await refresh(); if (nav.canGoBack()) nav.goBack(); };
    return <View style={{ flex: 1 }}><pick.Component onDone={done} /><View style={{ padding: space.l, paddingBottom: space.xl }}><Button kind="quiet" title="Back to all sign-ins" onPress={() => setPick(null)} /></View></View>;
  }
  const left = signIns().filter((m) => !roles.includes(m.role)); const client = left.find((m) => m.role === 'client'); const work = left.filter((m) => m.role !== 'client');
  return (
    <Screen>
      <Title>{roles.length ? 'Sign in to another portal' : 'Sign in'}</Title>
      {client ? <Card><H2>Clients</H2><P>Follow your jobs, sign, pay and book again.</P><Button title="Sign in or create an account" onPress={() => setPick(client)} /><P quiet>No account yet? You can ask for a quote without one.</P><Button kind="quiet" title="Get a quote" onPress={() => go('ClientQuoteForm')} /></Card> : null}
      {work.length ? <View style={{ gap: space.s }}><H2>Work with CleanGuys</H2><Card><Lined>{work.map((m) => <LinkRow key={m.role} title={m.label} detail={m.blurb} icon={ICON[m.role]} onPress={() => setPick(m)} />)}</Lined></Card></View> : null}
      {left.length ? null : <P>You are signed in everywhere on this phone. Settings has the way to sign out.</P>}
    </Screen>
  );
}
