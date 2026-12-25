import { createContext, useContext, useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { BackHandler, Text, View } from 'react-native';
import { ScreenGuard } from '@almash/kit/native-app/problem';
import { HeadCtx } from '@almash/kit/src/native-app/rn/bar-head.ts';
import { Pressy } from '@almash/kit/native-app/ui';
import { HIT, space, type, useTheme } from '@almash/kit/native-app/theme';
import type { IconName } from '../menu';
import { TabShown } from '../shown';
import { allScreens } from '../slices';
import { Icon } from './icons';
import { useShape } from './layout';
import { Pane } from './pane';

// A list with the page of the row beside it, where there is room for both (an open iPhone Duo, an iPad); on a phone the row
// opens its page over the list as before. The rows do not know: `useGo` asks the pane first. Folding the phone with a page
// open beside the list keeps that page up, with what was typed in it, and a way back to the list.
const Tabs = createContext(false);
/** Set by the shell: its tabs may take the left side of the window. */
export const WithTabs = Tabs.Provider;

function Split({ opens, title, icon, empty, children }: { /** The screens a row of this list opens. */ opens: readonly string[]; /** The list's name, on the way back to it. */ title: string; icon: IconName; empty: string; children: ReactNode }) {
  const { c } = useTheme(); const { split, list } = useShape(useContext(Tabs)); const shown = useContext(TabShown);
  const [open, setOpen] = useState<{ screen: string; params: Record<string, string> } | null>(null);
  const page = open ? allScreens[open.screen] : null; const alone = !split && page !== null;
  useEffect(() => {
    if (!alone || !shown) return;
    const s = BackHandler.addEventListener('hardwareBackPress', () => { setOpen(null); return true; });
    return () => s.remove();
  }, [alone, shown]);
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.bg }}>
      <View style={{ display: alone ? 'none' : 'flex', ...(split ? { width: list, borderRightWidth: 1, borderColor: c.line } : { flex: 1 }) }}>
        <TabShown.Provider value={shown && !alone}>
          <Pane.Provider value={{ on: open?.params.id ?? null, open: (screen, params) => { if (!split || !opens.includes(screen)) return false; setOpen({ screen, params }); return true; } }}>{children}</Pane.Provider>
        </TabShown.Provider>
      </View>
      {page && open ? (
        <View style={{ flex: 1 }}>
          {alone ? <Pressy label={`Back to ${title}`} onPress={() => setOpen(null)}>
            <View style={{ minHeight: HIT, flexDirection: 'row', alignItems: 'center', gap: space.xs, paddingHorizontal: space.m }}><Icon name="back" size={20} /><Text style={{ fontSize: type.body, fontWeight: '600', color: c.ink }}>{title}</Text></View>
          </Pressy> : null}
          {/* the bar over both is the list's: the page beside it keeps its own heading and search */}
          <HeadCtx.Provider value={null}><Pane.Provider value={null}><ScreenGuard key={JSON.stringify(open)}><page.Component params={open.params} /></ScreenGuard></Pane.Provider></HeadCtx.Provider>
        </View>
      ) : split ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: space.m, padding: space.xl }}>
          <View style={{ width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface }}><Icon name={icon} size={28} /></View>
          <Text style={{ maxWidth: 320, textAlign: 'center', fontSize: type.body, lineHeight: 22, color: c.text2 }}>{empty}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** The list of a screen with its page beside it: `export const StaffJobs = beside({ ... }, List)`. A screen that is itself
 *  opened on one row (`params.id`) shows that row alone. */
export function beside<P extends { params?: Record<string, string> }>(o: Omit<Parameters<typeof Split>[0], 'children'>, List: ComponentType<P>) {
  return function Beside(p: P) { return p.params?.id ? <List {...p} /> : <Split {...o}><List {...p} /></Split>; };
}
