import { useContext, useEffect, useState, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { NavigationContainerRefContext } from '@react-navigation/native';
import { UploadTray } from '@almash/kit/native-app/upload-parts';
import { ME, uploads } from './uploads';
import { ChatLauncher } from './chat';
import { CookieNotice } from './cookies';
import { GuideOverlay } from './guide';
import { pathFor } from './guide-core';
import { matchLink } from './links';
import { registry } from './guide-target';
import { TABBAR } from './shell';
import { allLinks, allScreens } from './slices';
import { useShape } from './ui/layout';
import { RAIL } from './ui/shape';

// The site-wide widgets of the website, on every screen of the app: the cookie notice (first open), the live chat
// (public and client screens) and what Guide me opens (the buttons of both are in the top bar). They float over the navigation, above the tab bar on the home
// screens and near the edge on a pushed screen, and take no touch outside their own buttons.
// where the website shows no chat: the staff and Admin portals, the crew and partner portals and the sign-in and link pages
const NO_CHAT = /^\/(admin|staff|subcontractor|fleet|investor|sign-in|sso|unsubscribe|pay|sign|invoice|q|wl)(\/|$)/;

export function Overlays({ roles, fns, open }: { roles: string[]; fns: string[]; /** opens the page of a save that needs the person, or an item of the chat */ open: (path: string) => void }) {
  const nav = useContext(NavigationContainerRefContext);
  const [route, setRoute] = useState<{ name?: string; params?: object } | undefined>(undefined);
  useEffect(() => {
    if (!nav) return;
    const read = () => setRoute(nav.getCurrentRoute() as never);
    read();
    return nav.addListener('state', read);
  }, [nav]);
  const home = !route || route.name !== 'Page';
  const { rail, edges } = useShape(home); // a page over the tabs has none to stay clear of
  const bottom = (home && !rail ? TABBAR : 0) + edges.bottom + 12; const left = edges.left + (rail ? RAIL : 0);
  useSyncExternalStore(registry.subscribe, () => registry.version, () => 0); // the open tab says where the person is
  const path = pathFor(route as never, allLinks, registry.homePage());
  const chat = !NO_CHAT.test(path);
  const privacy = () => { const m = matchLink('/privacy', allLinks); if (m && allScreens[m.screen] && nav) (nav as unknown as { navigate: (n: string, p: object) => void }).navigate('Page', m); };
  return (
    <View testID="overlays" pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>
      {chat ? <ChatLauncher page={path || '/'} openPage={open} /> : null}
      {roles.some((r) => r === 'staff' || r === 'client') ? <GuideOverlay roles={roles} fns={fns} bottom={bottom} left={left} /> : null}
      <UploadTray box={uploads} user={ME} open={open} bottom={home && !rail ? TABBAR : 0} />
      <CookieNotice onPrivacy={privacy} />
    </View>
  );
}
