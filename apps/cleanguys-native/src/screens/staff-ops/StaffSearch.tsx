import { useEffect, useState } from 'react';
import { Button, Card, Field, Note, P, Row } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { Screen } from '../../guide-scroll';
import type { Copy, Hit } from '../../api/staff-ops';
import type { ScreenProps } from '../../slice';
import { useOpen } from '../staff/parts';
import { ops } from './parts';
import { Title } from '../../ui/title';

// The site's /staff/search: one box for leads, clients, quotes, jobs and crew companies. From two letters.
export function StaffSearch({ params }: ScreenProps) {
  const open = useOpen();
  const [q, setQ] = useState(params.q ?? ''); const [done, setDone] = useState<string | null>(null); const [hits, setHits] = useState<Hit[]>([]);
  const [copy, setCopy] = useState<Copy>({}); const [busy, setBusy] = useState(false); const [error, setError] = useState<string | null>(null);
  async function run() {
    const t = q.trim(); setError(null); setBusy(true);
    const r = await ops.read<Hit[]>('search', { q: t }); setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    setCopy(r.data.copy); setHits(r.data.data); setDone(t.length < 2 ? null : t);
  }
  // the first read also brings the page's words; a search typed before (a link with ?q=) runs at once
  useEffect(() => { Promise.resolve().then(run); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Screen>
      <Title>{copy.title ?? ''}</Title>
      {copy.sub ? <P quiet>{copy.sub}</P> : null}
      <Field label="Search" value={q} onChangeText={setQ} maxLength={80} placeholder="Name, email, phone or number" returnKeyType="search" enterKeyHint="search" onSubmitEditing={run} autoCapitalize="none" autoCorrect={false} />
      <Button title="Search" busy={busy} onPress={run} />
      {error ? <Note kind="bad">{error}</Note> : null}
            {done === null ? (copy.short ? <Empty title={copy.short} /> : null) : (
        <Card>
          <P quiet>{`${hits.length} found`}</P>
          {hits.length === 0 ? <Empty title={`Nothing matches “${done}”.`} /> : hits.map((h) => <Row key={`${h.kind}-${h.url}`} title={h.title} detail={h.sub} trailing={h.kind} onPress={open(h.url) ?? undefined} />)}
        </Card>
      )}
    </Screen>
  );
}
