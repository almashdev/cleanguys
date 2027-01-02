import { useCallback, useState } from 'react';
import { CHANNEL_WORD, updateTitle, type HistoryRow } from '@almash/kit/src/inbox/model.ts';
import { Button, Note, P, Skeleton } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import type { ScreenProps } from '../../slice';
import { Empty } from '../../ui/rows';
import { Title } from '../../ui/title';
import { Go, Section, useOpen, when } from '../staff/parts';
import { askInbox, useEvery } from './StaffInbox';

// "Messages and history" of the site's job page (kit inbox): every message, update, visit and job of one client, newest first.
export function StaffHistory({ params }: ScreenProps) {
  const open = useOpen(); const [rows, setRows] = useState<HistoryRow[] | null>(null); const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    const r = await askInbox<{ rows: HistoryRow[] }>({ action: 'read', what: 'history', person: params.id });
    if (r.ok) { setRows(r.data.data.rows); setError(null); } else setError(r.error);
  }, [params.id]);
  useEvery(load, 60);
  return (
    <Screen onRefresh={load}>
      <Title>Messages and history</Title>
      {error ? <><Note kind="bad">{error}</Note><Button kind="quiet" title="Try again" onPress={load} /></> : !rows ? <Skeleton lines={5} /> : !rows.length ? <Empty title="Nothing yet." /> : (
        <Section title="Newest first"><>{rows.map((r, i) => {
          const to = open(r.url); const title = r.kind === 'message' ? [r.channel && CHANNEL_WORD[r.channel], r.note ? 'only staff' : r.sent ? `from ${r.who ?? 'us'}` : 'from them'].filter(Boolean).join(', ') : r.kind === 'update' ? updateTitle(r.title) : r.title ?? '';
          const detail = [r.kind === 'message' ? r.title : null, r.detail, r.state].filter(Boolean).join('\n');
          return to ? <Go key={i} title={title} detail={detail} trailing={when(r.at)} onPress={to} /> : <P key={i}>{[`${title}, ${when(r.at)}`, detail].filter(Boolean).join('\n')}</P>;
        })}</></Section>)}
    </Screen>
  );
}
