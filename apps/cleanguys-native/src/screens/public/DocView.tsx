import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Text, View, type FlatList } from 'react-native';
import { Button, Pressy, Skeleton } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { Screen } from '../../guide-scroll';
import { PullList } from '../../ui/pull-list';
import { useBarTitle } from '@almash/kit/native-app/bar';
import { HIT, ThemeProvider, space, type, useTheme, type BrandTheme } from '@almash/kit/native-app/theme';
import { brand } from '../../brand';
import { openTarget, publicApi, type PageDoc } from '../../api/public';
import { useGo } from '../../nav';
import { allLinks, allScreens } from '../../slices';
import { api } from '../../session';
import { reopenCookies } from '../../cookies';
import { BlockView } from './Blocks';
import { Title } from '../../ui/title';

// One page of the site as a native screen: fetch its page document, draw its blocks in a pull-down list (refresh, and the
// tray: get a quote, search, contact), with loading, empty, error and offline states. Pages are kept for five minutes so
// going back is instant; a pull refreshes.
const pub = publicApi(api.call);
const KEEP = 5 * 60_000;
const kept = new Map<string, { doc: PageDoc; at: number }>();
type State = { status: 'loading' } | { status: 'ok'; doc: PageDoc } | { status: 'error'; code: string; error: string };

export function usePage(path: string) {
  const first = kept.get(path); const [state, setState] = useState<State>(first ? { status: 'ok', doc: first.doc } : { status: 'loading' });
  const load = useCallback(async (force = false) => {
    const hit = kept.get(path);
    if (hit && !force && Date.now() - hit.at < KEEP) { setState({ status: 'ok', doc: hit.doc }); return; }
    const r = await pub.page(path);
    if (r.ok) { kept.set(path, { doc: r.data, at: Date.now() }); setState({ status: 'ok', doc: r.data }); }
    else setState((s) => (s.status === 'ok' ? s : { status: 'error', code: r.code, error: r.error }));
  }, [path]);
  useEffect(() => { setState(kept.get(path) ? { status: 'ok', doc: kept.get(path)!.doc } : { status: 'loading' }); load(); }, [path, load]);
  return { state, reload: () => load(true) };
}

/** A partner site shows its own colour: a nested theme with the company's colour as the accent. */
function partnerTheme(color: string, name: string): BrandTheme {
  return { name, light: { ...brand.light, ink: color, ink2: color, accentInk: color }, dark: { ...brand.dark, ink: color, ink2: color, accentInk: color } };
}

export function DocScreen({ path }: { path: string }) {
  const { state, reload } = usePage(path);
  const go = useGo();
  const list = useRef<FlatList<PageDoc['blocks'][number]> | null>(null);
  const doc = state.status === 'ok' ? state.doc : null;
  const open = useCallback((href: string) => {
    const t = openTarget(href, allLinks, allScreens);
    if (t.kind === 'external') Linking.openURL(t.url).catch(() => {});
    else if (t.kind === 'screen') go(t.screen, t.params);
    else if (t.kind === 'none') go('NeedAccount', { path: href });
    else if (t.kind === 'anchor' && t.id === 'cookie-settings') reopenCookies();
    else if (t.kind === 'anchor' && doc) {
      const at = doc.blocks.findIndex((b) => b.id === t.id);
      if (at >= 0) list.current?.scrollToIndex({ index: at, animated: true, viewPosition: 0 });
    }
  }, [go, doc]);
  const actions = useMemo(() => [{ id: 'quote', label: 'Get a quote' }, { id: 'search', label: 'Search' }, { id: 'contact', label: 'Contact' }], []);
  const run = (id: string) => { if (id === 'quote') go('QuoteRequest'); else if (id === 'search') go('Search'); else if (id === 'contact') go('Contact'); };

  if (state.status === 'loading') return <Screen><Skeleton lines={8} /></Screen>;
  if (state.status === 'error') {
    const off = state.code === 'offline'; const missing = state.code === 'not_found';
    return <Screen><Empty title={off ? 'You are offline' : missing ? 'Page not found' : 'This page did not load'} body={missing ? 'That page does not exist or has moved.' : state.error} /><Button title="Try again" onPress={reload} /><Button kind="quiet" title="Go to the home page" onPress={() => go('Home')} /></Screen>;
  }
  const d = state.doc; const first = d.blocks[0]; // a page that opens with a plain heading gets it as its title
  const view = (
    <PullList<PageDoc['blocks'][number]>
      listRef={list}
      data={d.blocks} keyExtractor={(_b, i) => String(i)} actions={actions} onAction={run} onRefresh={reload}
      contentContainerStyle={{ padding: space.l, gap: space.m }} keyboardShouldPersistTaps="handled"
      onScrollToIndexFailed={(e) => list.current?.scrollToOffset({ offset: e.averageItemLength * e.index, animated: true })}
      header={d.trail.length ? <Trail trail={d.trail} open={open} /> : undefined}
      renderItem={({ item, index }) => index === 0 && first?.type === 'heading' ? <Title>{first.text}</Title> : <BlockView b={item} open={open} i={Math.min(index, 4)} />}
      ListEmptyComponent={<Empty title="Nothing here yet" body="Pull down to refresh." />}
    />
  );
  const page = <>{first?.type === 'hero' ? <HeroTitle title={d.trail.length ? first.title : d.brand?.name ?? 'CleanGuys'} /> : null}{view}</>;
  return d.brand ? <ThemeProvider theme={partnerTheme(d.brand.color, d.brand.name)}>{page}</ThemeProvider> : page;
}

/** A page that opens with a banner has its title there: the bar says it once the banner has scrolled away. The home page is a tab,
    where the bar's title always shows: it says the business there, never the banner's words a second time. */
function HeroTitle({ title }: { title: string }) { useBarTitle(title, true); return null; }

/** The breadcrumb row: Home / Services / Window Cleaning. */
function Trail({ trail, open }: { trail: PageDoc['trail']; open: (href: string) => void }) {
  const { c } = useTheme();
  const home = trail[0]?.label === 'Home' ? trail[0].href ?? '/' : '/';
  const rest = trail[0]?.label === 'Home' ? trail.slice(1) : trail;
  return (
    <View accessibilityLabel="Breadcrumb" style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
      <Pressy label="Home" role="link" onPress={() => open(home)} style={{ minWidth: HIT }}><Text style={{ color: c.ink, fontSize: type.small, textDecorationLine: 'underline', paddingRight: space.xs }}>Home</Text></Pressy>
      {rest.map((t, i) => (
        <View key={t.label + i} style={{ flexDirection: 'row', alignItems: 'center' }}>
          <Text style={{ color: c.text2, fontSize: type.small }}>{' / '}</Text>
          {t.href && i < rest.length - 1 ? <Pressy label={t.label} role="link" onPress={() => open(t.href!)} style={{ minWidth: HIT }}><Text style={{ color: c.ink, fontSize: type.small, textDecorationLine: 'underline' }}>{t.label}</Text></Pressy> : <Text accessibilityState={{ selected: true }} style={{ color: c.text2, fontSize: type.small }}>{t.label}</Text>}
        </View>
      ))}
    </View>
  );
}
