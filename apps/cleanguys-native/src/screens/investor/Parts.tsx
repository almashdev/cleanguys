import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, H2, Note, P, Reveal } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import type { InvestorFeedItem, InvestorKind } from '../../api/investor';
import { investor } from './data';
import { openDocument } from './open';

/** The library's sections and rows; each row opens its file with the phone's own viewer. `limit` keeps the first rows (the dashboard shows four). */
export function DocRows({ kinds, limit }: { kinds: InvestorKind[]; limit?: number }) {
  const [busy, setBusy] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  if (!kinds.length) return <P quiet>The documents are being prepared. Each one is emailed to you as it is added.</P>;
  let left = limit ?? Infinity;
  async function open(id: string, title: string) {
    setBusy(id); setErr(null);
    const r = await investor.open(id);
    if (!r.ok) setErr(r.error); else setErr(await openDocument(r.data, title));
    setBusy(null);
  }
  return (
    <View style={{ gap: space.m }}>
      {err ? <Note kind="bad">{err}</Note> : null}
      {kinds.map((k) => {
        if (left <= 0) return null;
        const items = k.items.slice(0, left); left -= items.length;
        return (
          <View key={k.key} style={{ gap: space.s }}>
            <H2>{k.label}</H2>
            {items.map((i, n) => (
              <Reveal key={i.id} i={n}>
                <Card>
                  <P>{i.title}</P>
                  <P quiet>{i.line}</P>
                  <Button kind="quiet" title={i.file_kind === 'link' ? 'Open deck' : 'Open PDF'} busy={busy === i.id} onPress={() => open(i.id, i.title)} />
                </Card>
              </Reveal>
            ))}
          </View>
        );
      })}
    </View>
  );
}

/** What's new: what each release added, newest first. `compact` shows three releases with three points each. */
export function WhatsNew({ business, feed, compact = false }: { business: string; feed: InvestorFeedItem[]; compact?: boolean }) {
  if (!feed.length) return <Card><H2>{`What's new at ${business}`}</H2><P quiet>The first release notes appear here as they are written.</P></Card>;
  return (
    <Card>
      <H2>{`What's new at ${business}`}</H2>
      {!compact ? <P quiet>{`What each release of the ${business} platform added, in plain words, newest first.`}</P> : null}
      {feed.map((f) => (
        <View key={f.id} style={{ gap: 2 }}>
          <P>{f.title}</P>
          <P quiet>{f.date ?? 'built, going live soon'}</P>
          {f.points.slice(0, compact ? 3 : undefined).map((p) => <P key={p} quiet>{`• ${p}`}</P>)}
        </View>
      ))}
    </Card>
  );
}
