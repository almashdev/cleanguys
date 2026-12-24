import { useEffect, useMemo, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pressy } from '@almash/kit/native-app/ui';
import { HIT, radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import { registry } from './guide-target';
import { VIEW_BASE, VIEW_LABEL, staffRole, viewsFor, type IconName, type ViewId } from './menu';
import { useGo } from './nav';
import { All } from './screens/All';
import { TabShown } from './shown';
import type { Tab } from './slice';
import { allPortals } from './slices';
import { ScreenGuard } from '@almash/kit/native-app/problem';
import { Icon } from './ui/icons';

// The home of the app: a slim bar with the logo and where you are, the open tab, and up to five tabs at the bottom. A
// signed-in person starts in their own portal; the All tab holds every other page, and the way to another portal. An
// opened tab stays ready, so going back to it is instant, and it reads again when it shows.
export const TABBAR = 58;
// the site's own logo files, the one for light and the one for dark
const LIGHT = require('../assets/logo-on-light.png'); const DARK = require('../assets/logo-on-dark.png');

/** The tabs of a portal for this person (the shell adds All). */
export function tabsOf(view: ViewId, fns: string[]): Tab[] {
  const role = staffRole(fns);
  return (allPortals.find((p) => p.id === view)?.tabs ?? []).filter((t) => !t.fns || (role !== null && t.fns.includes(role))).slice(0, 4);
}

export function Shell({ roles, fns }: { roles: string[]; fns: string[] }) {
  const { c, dark } = useTheme(); const insets = useSafeAreaInsets(); const go = useGo();
  const views = useMemo(() => viewsFor(roles), [roles]);
  const [picked, setPicked] = useState<ViewId | null>(null);
  const view = picked && views.includes(picked) ? picked : views[0]!;
  const [tid, setTid] = useState('');
  const [seen, setSeen] = useState<string[]>([]);
  const show = (v: ViewId) => { setPicked(v); setTid(''); setSeen([]); };
  const tabs: Tab[] = [...tabsOf(view, fns), { id: 'all', label: 'All', icon: 'all', path: `${VIEW_BASE[view]}/more`, render: () => <All view={view} views={views} setView={show} /> }];
  const tab = tabs.find((t) => t.id === tid) ?? tabs[0]!;
  useEffect(() => { registry.setTab(tab.path); }, [tab.path]);
  const mounted = tabs.filter((t) => t.id === tab.id || seen.includes(t.id));
  const open = (id: string) => { setSeen((s) => [...new Set([...s, tab.id, id])]); setTid(id); };
  const top = (name: IconName, label: string, screen: string) => <Pressy label={label} onPress={() => go(screen)}><View style={{ width: HIT, height: HIT, alignItems: 'center', justifyContent: 'center' }}><Icon name={name} size={22} color={c.text} /></View></Pressy>;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <View style={{ paddingTop: insets.top, paddingLeft: insets.left + space.l, paddingRight: insets.right + space.s, backgroundColor: c.card, borderBottomWidth: 1, borderColor: c.line }}>
        <View style={{ minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          <Image source={dark ? DARK : LIGHT} accessibilityLabel="CleanGuys" resizeMode="contain" style={{ width: 85, height: 32 }} />
          <Text numberOfLines={1} style={{ flex: 1, fontSize: type.body, fontWeight: '600', color: c.text2 }}>{view === 'public' ? '' : VIEW_LABEL[view]}</Text>
          {view === 'staff' ? top('search', 'Search', 'StaffSearch') : view === 'public' ? top('search', 'Search', 'Search') : null}
          {top('settings', 'Settings', 'Settings')}
        </View>
      </View>
      <View style={{ flex: 1, paddingLeft: insets.left, paddingRight: insets.right }}>
        {mounted.map((t) => (
          <View key={`${view}-${t.id}`} style={{ flex: 1, display: t.id === tab.id ? 'flex' : 'none' }}>
            <TabShown.Provider value={t.id === tab.id}><ScreenGuard>{t.render()}</ScreenGuard></TabShown.Provider>
          </View>
        ))}
      </View>
      <View accessibilityRole="tablist" style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: c.line, backgroundColor: c.card, paddingBottom: insets.bottom, paddingLeft: insets.left, paddingRight: insets.right }}>
        {tabs.map((t) => {
          const on = t.id === tab.id;
          return (
            <Pressy key={t.id} role="tab" label={on ? `${t.label}, open` : t.label} onPress={() => open(t.id)} style={{ flex: 1 }}>
              <View style={{ minHeight: TABBAR, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                <View style={{ paddingHorizontal: space.m, paddingVertical: 3, borderRadius: radius.outer, backgroundColor: on ? c.accent : 'transparent' }}><Icon name={t.icon} size={22} color={on ? c.ink : c.text2} /></View>
                <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontSize: 12, fontWeight: on ? '700' : '500', color: on ? c.ink : c.text2 }}>{t.label}</Text>
              </View>
            </Pressy>
          );
        })}
      </View>
    </View>
  );
}
