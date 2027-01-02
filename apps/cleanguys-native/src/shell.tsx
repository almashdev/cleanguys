import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { Pressy } from '@almash/kit/native-app/ui';
import { BarFrame, type BarItem } from '@almash/kit/native-app/bar';
import { radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import { registry } from './guide-target';
import { VIEW_BASE, VIEW_LABEL, staffRole, viewsFor, type ViewId } from './menu';
import { All } from './screens/All';
import { TabShown } from './shown';
import type { Tab } from './slice';
import { allPortals } from './slices';
import { SavedLine } from '@almash/kit/native-app/saved-files';
import { ScreenGuard } from '@almash/kit/native-app/problem';
import { onTabJump, takeTab } from './tab-jump';
import { Icon } from './ui/icons';
import { useShape } from './ui/layout';
import { RAIL } from './ui/shape';
import { WithTabs } from './ui/split';

// The home of the app: the open tab under its own bar (its name, its buttons, and the switch between portals for a person
// who holds more than one), and up to five tabs, at the bottom or, on a wide window, at the left. A
// signed-in person starts in their own portal; the All tab holds every other page, and the way to another portal. An
// opened tab stays ready, so going back to it is instant, and it reads again when it shows.
export const TABBAR = 58;
const PUBLIC = 'Public pages';

/** The tabs of a portal for this person (the shell adds All). */
export function tabsOf(view: ViewId, fns: string[]): Tab[] {
  const role = staffRole(fns);
  return (allPortals.find((p) => p.id === view)?.tabs ?? []).filter((t) => !t.fns || (role !== null && t.fns.includes(role))).slice(0, 4);
}

export function Shell({ roles, fns }: { roles: string[]; fns: string[] }) {
  const { c } = useTheme(); const { rail, edges: insets } = useShape();
  const views = useMemo(() => viewsFor(roles), [roles]);
  const [picked, setPicked] = useState<ViewId | null>(null);
  const view = picked && views.includes(picked) ? picked : views[0]!;
  const [tid, setTid] = useState('');
  const [seen, setSeen] = useState<string[]>([]);
  const show = (v: ViewId) => { setPicked(v); setTid(''); setSeen([]); };
  const tabs: Tab[] = [...tabsOf(view, fns), { id: 'all', label: 'All', icon: 'all', path: `${VIEW_BASE[view]}/more`, render: () => <All view={view} views={views} setView={show} /> }];
  const tab = tabs.find((t) => t.id === tid) ?? tabs[0]!;
  useEffect(() => { registry.setTab(tab.path); }, [tab.path]);
  // a link or an alert that names a tab (App.tsx): the open portal's tab first, else the portal that has it
  useEffect(() => {
    const jump = () => {
      const path = takeTab(); if (!path) return;
      for (const v of [view, ...views]) {
        const t = tabsOf(v, fns).find((x) => x.path === path);
        if (!t) continue;
        setPicked(v); setSeen((s) => (v === view ? [...new Set([...s, t.id])] : [t.id])); setTid(t.id); return;
      }
    };
    queueMicrotask(jump);
    return onTabJump(jump);
  }, [view, views, fns]);
  const mounted = tabs.filter((t) => t.id === tab.id || seen.includes(t.id));
  const open = (id: string) => { setSeen((s) => [...new Set([...s, tab.id, id])]); setTid(id); };
  // the public pages are a view of their own, so everyone signed in has at least two; a visitor has one and no switch
  const portals: BarItem | null = views.length > 1 ? { label: 'Switch portal', items: views.map((v) => ({ label: v === 'public' ? PUBLIC : VIEW_LABEL[v], on: v === view, onPress: () => show(v) })) } : null;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {/* one tree for both places of the tabs, so a page keeps its scroll and what was typed when the phone is folded */}
      <View style={{ flex: 1, flexDirection: rail ? 'row-reverse' : 'column' }}>
      <View style={{ flex: 1, paddingLeft: rail ? 0 : insets.left, paddingRight: insets.right }}>
        <WithTabs value>{mounted.map((t) => (
          <View key={`${view}-${t.id}`} style={{ flex: 1, display: t.id === tab.id ? 'flex' : 'none' }}>
            <TabShown.Provider value={t.id === tab.id}><BarFrame at={{ tab: `${view}:${t.id}` }} title={view === 'public' && t.id === 'home' ? VIEW_LABEL.public : t.label} extra={{ portals }}><SavedLine /><ScreenGuard>{t.render()}</ScreenGuard></BarFrame></TabShown.Provider>
          </View>
        ))}</WithTabs>
      </View>
      <View accessibilityRole="tablist" style={{ borderColor: c.line, backgroundColor: c.card, paddingLeft: insets.left, paddingBottom: insets.bottom, ...(rail ? { width: RAIL + insets.left, paddingTop: insets.top + space.s, borderRightWidth: 1 } : { flexDirection: 'row', borderTopWidth: 1, paddingRight: insets.right }) }}>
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
