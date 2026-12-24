import { useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { NavigationContainerRefContext } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChatLauncher } from './chat';
import { CookieNotice } from './cookies';
import { GuideOverlay } from './guide';
import { pathFor } from './guide-core';
import { matchLink } from './links';
import { registry } from './guide-target';
import { TABBAR } from './shell';
import { allLinks, allScreens } from './slices';

// The site-wide widgets of the website, on every screen of the app: the cookie notice (first open), the live chat button
// (public and client screens) and Guide me (signed in). They float over the navigation, above the tab bar on the home
// screens and near the edge on a pushed screen, and take no touch outside their own buttons.
// where the website shows no chat: the staff and Admin portals, the crew and partner portals and the sign-in and link pages
const NO_CHAT = /^\/(admin|staff|subcontractor|fleet|investor|sign-in|sso|unsubscribe|pay|sign|invoice|q|wl)(\/|$)/;

export function Overlays({ roles, fns }: { roles: string[]; fns: string[] }) {
  const nav = useContext(NavigationContainerRefContext);
  const insets = useSafeAreaInsets();
  const [route, setRoute] = useState<{ name?: string; params?: object } | undefined>(undefined);
  useEffect(() => {
    if (!nav) return;
    const read = () => setRoute(nav.getCurrentRoute() as never);
    read();
    return nav.addListener('state', read);
  }, [nav]);
  const home = !route || route.name !== 'Page';
  const bottom = (home ? TABBAR : 0) + insets.bottom + 12;
  useSyncExternalStore(registry.subscribe, () => registry.version, () => 0); // the open tab says where the person is
  const path = pathFor(route as never, allLinks, registry.homePage());
  const chat = !NO_CHAT.test(path);
  const privacy = () => { const m = matchLink('/privacy', allLinks); if (m && allScreens[m.screen] && nav) (nav as unknown as { navigate: (n: string, p: object) => void }).navigate('Page', m); };
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      {chat ? <ChatLauncher page={path || '/'} bottom={bottom} /> : null}
      {roles.some((r) => r === 'staff' || r === 'client') ? <GuideOverlay roles={roles} fns={fns} bottom={bottom} /> : null}
      <CookieNotice onPrivacy={privacy} bottom={0} />
    </View>
  );
}
