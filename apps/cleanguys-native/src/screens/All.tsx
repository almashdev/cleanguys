import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Card, Field, H2 } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { useSession } from '../app-session';
import { Screen } from '../guide-scroll';
import { matchLink } from '../links';
import { GIFTS, VIEW_LABEL, findIn, groupsFor, staffRole, type ViewId } from '../menu';
import { useGo } from '../nav';
import { allLinks, allScreens } from '../slices';
import { cl } from './client/parts';
import { Empty, LinkRow, Lined } from '../ui/rows';
import { Title, useFind } from '../ui/title';

/** The last tab of every portal: each page this person may open, in groups, with a search; then the other portals and this phone's settings. */
export function All({ view, views, setView }: { view: ViewId; views: ViewId[]; setView: (v: ViewId) => void }) {
  const go = useGo(); const { roles, fns } = useSession(); const [q, setQ] = useState('');
  const [gifts, setGifts] = useState(false);
  useEffect(() => { let live = true; cl.gifts().then((r) => { if (live) setGifts(r.ok && r.data.shown); }).catch(() => undefined); return () => { live = false; }; }, []);
  const groups = findIn(groupsFor(view, staffRole(fns)).map((g) => ({ ...g, items: g.items.filter((x) => x !== GIFTS || gifts) })), q);
  const inBar = useFind({ placeholder: 'Find a page', value: q, onChange: setQ });
  const others = views.filter((v) => v !== view);
  return (
    <Screen>
      <Title>All pages</Title>
      {inBar ? null : <Field label="Find a page" value={q} onChangeText={setQ} autoCapitalize="none" autoCorrect={false} returnKeyType="search" />}
      {groups.length ? null : <Empty title="No page matches." body="Try another word." />}
      {groups.map((g) => (
        <View key={g.title} style={{ gap: space.s }}>
          <H2>{g.title}</H2>
          <Card><Lined>{g.items.map((x) => { const m = matchLink(x.href, allLinks); return m && allScreens[m.screen] ? <LinkRow key={x.href} title={x.label} detail={x.detail} icon={x.icon} onPress={() => go(m.screen, m.params)} /> : null; })}</Lined></Card>
        </View>
      ))}
      {q ? null : (
        <View style={{ gap: space.s }}>
          <H2>This phone</H2>
          <Card><Lined>{[
            ...others.map((v) => <LinkRow key={v} title={v === 'public' ? 'Open the public pages' : `Switch to ${VIEW_LABEL[v]}`} icon={v === 'public' ? 'globe' : 'user'} onPress={() => setView(v)} />),
            <LinkRow key="settings" title="Settings" detail="Unlock, alerts, privacy and signing out" icon="settings" onPress={() => go('Settings')} />,
            <LinkRow key="signin" title={roles.length ? 'Sign in to another portal' : 'Sign in'} icon="user" onPress={() => go('Account')} />
          ]}</Lined></Card>
        </View>
      )}
    </Screen>
  );
}
