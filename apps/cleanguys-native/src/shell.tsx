import { useEffect, useMemo, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { Pressy } from '@almash/kit/native-app/ui';
import { HIT, radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import { ChatButton, GuideButton } from './guide-button';
import { registry } from './guide-target';
import { VIEW_BASE, VIEW_LABEL, staffRole, viewsFor, type IconName, type ViewId } from './menu';
import { useGo } from './nav';
import { All } from './screens/All';
import { TabShown } from './shown';
import type { Tab } from './slice';
import { allPortals } from './slices';
import { ScreenGuard } from '@almash/kit/native-app/problem';
import { Icon } from './ui/icons';
import { useShape } from './ui/layout';
import { RAIL } from './ui/shape';
import { WithTabs } from './ui/split';

// The home of the app: a slim bar with the logo and where you are, the open tab, and up to five tabs, at the bottom or, on a
// wide window, at the left. A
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
  const { c, dark } = useTheme(); const { rail, edges: insets } = useShape(); const go = useGo();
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
          <ChatButton words={rail} />
          <GuideButton words={rail} />
          {view === 'staff' ? top('search', 'Search', 'StaffSearch') : view === 'public' ? top('search', 'Search', 'Search') : null}
          {top('settings', 'Settings', 'Settings')}
        </View>
      </View>
      {/* one tree for both places of the tabs, so a page keeps its scroll and what was typed when the phone is folded */}
      <View style={{ flex: 1, flexDirection: rail ? 'row-reverse' : 'column' }}>
      <View style={{ flex: 1, paddingLeft: rail ? 0 : insets.left, paddingRight: insets.right }}>
        <WithTabs value>{mounted.map((t) => (
          <View key={`${view}-${t.id}`} style={{ flex: 1, display: t.id === tab.id ? 'flex' : 'none' }}>
            <TabShown.Provider value={t.id === tab.id}><ScreenGuard>{t.render()}</ScreenGuard></TabShown.Provider>
          </View>
        ))}</WithTabs>
      </View>
      <View accessibilityRole="tablist" style={{ borderColor: c.line, backgroundColor: c.card, paddingLeft: insets.left, paddingBottom: insets.bottom, ...(rail ? { width: RAIL + insets.left, paddingTop: space.s, borderRightWidth: 1 } : { flexDirection: 'row', borderTopWidth: 1, paddingRight: insets.right }) }}>
        {tabs.map((t) => {
          const on = t.id === tab.id;
          return (
            <Pressy key={t.id} role="tab" label={on ? `${t.label}, open` : t.label} onPress={() => open(t.id)} style={rail ? undefined : { flex: 1 }}>
              <View style={{ minHeight: TABBAR, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                <View style={{ paddingHorizontal: space.m, paddingVertical: 3, borderRadius: radius.outer, backgroundColor: on ? c.accent : 'transparent' }}><Icon name={t.icon} size={22} color={on ? c.ink : c.text2} /></View>
                <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={{ fontSize: type.small - 1, fontWeight: on ? '700' : '500', color: on ? c.ink : c.text2 }}>{t.label}</Text>
              </View>
            </Pressy>
          );
        })}
      </View>
      </View>
    </View>
  );
}
