import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { InputRef } from '../../rn-types';
import { Linking, type TextInput } from 'react-native';
import { Button, Field, Row, Skeleton } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { Screen } from '../../guide-scroll';
import { PullActionsList } from '@almash/kit/native-app/PullActions';
import { space } from '@almash/kit/native-app/theme';
import { openTarget, publicApi, searchItems, type SearchItem } from '../../api/public';
import { useGo } from '../../nav';
import { allLinks, allScreens } from '../../slices';
import { api } from '../../session';
import { guideScroll } from '../../guide-scroll';

// The site's search (a service, a page or a question): one list, filtered as you type; a short pull shows the field.
const pub = publicApi(api.call);
const GROUPS: Record<string, string> = { pages: 'Page', services: 'Service', help: 'Question', portals: 'Sign in' };
export function Search() {
  const go = useGo();
  const [items, setItems] = useState<SearchItem[] | null>(null); const [err, setErr] = useState<string | null>(null); const [q, setQ] = useState('');
  const input = useRef<InputRef>(null);
  const load = useCallback(async () => { const r = await pub.search(); if (r.ok) { setItems(r.data.items); setErr(null); } else setErr(r.error); }, []);
  useEffect(() => { load(); }, [load]);
  const shown = useMemo(() => searchItems(items ?? [], q), [items, q]);
  if (!items && !err) return <Screen><Skeleton lines={6} /></Screen>;
  if (!items) return <Screen><Empty title="Search did not load" body={err ?? undefined} /><Button title="Try again" onPress={load} /></Screen>;
  const open = (h: string) => { const t = openTarget(h, allLinks, allScreens); if (t.kind === 'screen') go(t.screen, t.params); else if (t.kind === 'external') Linking.openURL(t.url).catch(() => {}); else go('NeedAccount', { path: h }); };
  return (
    <PullActionsList<SearchItem> renderScrollComponent={guideScroll}
      data={shown} keyExtractor={(i) => i.h + i.t} onRefresh={load} hasSearch onSearch={() => input.current?.focus()}
      actions={[{ id: 'quote', label: 'Get a quote' }, { id: 'contact', label: 'Contact' }]} onAction={(id) => go(id === 'quote' ? 'QuoteRequest' : 'Contact')}
      contentContainerStyle={{ padding: space.l }}
      header={<Field {...({ ref: input } as object)} label="Search" value={q} onChangeText={setQ} placeholder="A service, a page or a question" autoCapitalize="none" returnKeyType="search" />}
      ListEmptyComponent={<Empty title="Nothing found" body="Try another word." />}
      renderItem={({ item }) => <Row title={item.t} detail={`${GROUPS[item.g] ?? ''}: ${item.s}`} onPress={() => open(item.h)} />}
    />
  );
}
