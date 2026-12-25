import { useCallback, useEffect, useState } from 'react';
import { Card, H2, P } from '@almash/kit/native-app/ui';
import type { GuideRead } from '../../api/staff-ops';
import type { ScreenProps } from '../../slice';
import { Chips, ListPage } from '../staff/parts';
import { GuideBody, ops } from './parts';

// The site's /staff/guide (kit learn guide): the guide for this portal, section by section, with the other guides of the
// person's roles as tabs. Searchable by pulling the list down.
type Sec = GuideRead['sections'][number];
export function StaffGuide({ params }: ScreenProps) {
  const [guides, setGuides] = useState<GuideRead[] | null>(null); const [error, setError] = useState<string | null>(null); const [loading, setLoading] = useState(true);
  const [portal, setPortal] = useState(params.portal ?? ''); const [q, setQ] = useState('');
  const load = useCallback(async () => { const r = await ops.academy<GuideRead[]>({ op: 'guides' }); if (r.ok) { setGuides(r.data); setError(null); } else setError(r.error); setLoading(false); }, []);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  const list = guides ?? []; const g = list.find((x) => x.portal === portal) ?? list[0];
  const needle = q.toLowerCase(); const shown = (g?.sections ?? []).filter((s) => !needle || `${s.title} ${s.blurb} ${s.html.replace(/<[^>]+>/g, ' ')}`.toLowerCase().includes(needle));
  return (
    <ListPage<Sec> bare title={g?.title ?? 'Guide'} sub={g?.blurb} read={{ error, loading, reload: load }} rows={shown} keyOf={(s) => s.slug} search={q} onSearch={setQ}
      empty={guides && !g ? 'The guide for your portal is being written. It shows here once it is ready.' : g && !g.sections.length ? 'This guide has no sections yet.' : q ? 'No section matches.' : ''}
      top={list.length > 1 ? <Chips label="Guides" options={list.map((x) => [x.portal, x.title] as const)} value={g?.portal ?? ''} onChange={setPortal} /> : undefined}
      render={(s) => <Card><H2>{s.title}</H2>{s.blurb ? <P quiet>{s.blurb}</P> : null}<GuideBody html={s.html} /></Card>} />
  );
}
