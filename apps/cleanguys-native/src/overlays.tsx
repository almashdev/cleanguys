import { useContext, useEffect, useState } from 'react';
import { View } from 'react-native';
import { NavigationContainerRefContext } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { HIT } from '@almash/kit/native-app/theme';
import { ChatLauncher } from './chat';
import { CookieNotice } from './cookies';
import { GuideOverlay } from './guide';
import { pathFor } from './guide-core';
import { matchLink } from './links';
import { allLinks, allScreens } from './slices';

// The site-wide widgets of the website, on every screen of the app: the cookie notice (first open), the live chat button
// (public and client screens) and Guide me (signed in). They float over the navigation, above the tab bar on the home
// screens and near the edge on a pushed screen, and take no touch outside their own buttons.
const TABS = HIT + 8;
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
  const bottom = (home ? TABS : 0) + insets.bottom + 16;
  // a person signed in to a portal other than the client's has no chat on the portal's home
  const portalHome = home && roles.some((r) => r !== 'client');
  const path = pathFor(route as never, allLinks, null);
  const chat = !portalHome && !NO_CHAT.test(path);
  const privacy = () => { const m = matchLink('/privacy', allLinks); if (m && allScreens[m.screen] && nav) (nav as unknown as { navigate: (n: string, p: object) => void }).navigate('Page', m); };
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      {chat ? <ChatLauncher page={path || '/'} bottom={bottom} /> : null}
      {roles.some((r) => r === 'staff' || r === 'client') ? <GuideOverlay roles={roles} fns={fns} bottom={bottom} /> : null}
      <CookieNotice onPrivacy={privacy} bottom={0} />
    </View>
  );
}
