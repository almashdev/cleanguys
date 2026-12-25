import { useState } from 'react';
import { Button, Card, H1, H2, P } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { detailRows, longDay, rangeText, type Ask, type RequestView } from '../../api/client';
import { PhotoPicker, sendPhotos } from '../quote/work';
import { Facts, Loaded, Msg, cl, useLoad } from './parts';

const STATUS: Record<string, { label: string; next: string }> = {
  requested: { label: 'Received', next: 'We are preparing your quote. You will get it by email within one business day.' },
  quoted: { label: 'Quote sent', next: 'Your quote is in your email. Reply to it with any question.' },
  accepted: { label: 'Accepted', next: 'Thanks. We will confirm your date with you.' },
  expired: { label: 'Expired', next: 'This quote has expired. Ask for a new one any time.' },
  declined: { label: 'Closed', next: 'This request is closed. Ask for a new quote any time.' }
};
/** The photos of a request that is still open: how many are in, and more to add. */
function Photos({ r, token, reload }: { r: RequestView; token: string; reload: () => Promise<void> }) {
  const [more, setMore] = useState<string[]>([]); const [left, setLeft] = useState(0); const [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const count = r.photos ?? 0; const room = Math.max((r.photos_max ?? 0) - count, 0);
  if (!count && !r.can_add_photos) return null;
  async function send() { setSaid(null); const failed = await sendPhotos(token, more, setLeft); setMore([]); setSaid(failed ? { ok: false, text: failed } : { ok: true, text: 'Your photos are added.' }); await reload(); }
  return (
    <Card>
      <H2>Photos</H2>
      <P>{count ? `${count === 1 ? '1 photo is' : `${count} photos are`} with your request.` : 'No photos yet. A photo of the work helps us price it without a visit.'}</P>
      {r.can_add_photos && room > 0 ? <PhotoPicker label="Add photos" max={room} photos={more} onChange={setMore} /> : null}
      <Msg m={said} />
      {more.length ? <Button title={more.length === 1 ? 'Add this photo' : `Add these ${more.length} photos`} busy={left > 0} onPress={send} /> : null}
    </Card>
  );
}
/** Where a quote request stands, by the private link in its confirmation email. Works signed out. */
export function MyRequest({ token }: { token: string }) {
  const s = useLoad(() => cl.request(token), [token]); const opts = useLoad(cl.quoteOptions); const asks: Ask[] = opts.data?.asks ?? [];
  return (
    <Loaded s={s}>{(r) => {
      const st = STATUS[r.status] ?? STATUS.requested!; const many = r.services && r.services.length > 1; const e = r.estimate;
      const rows: Array<[string, string]> = [['Status', st.label], [many ? 'Services' : 'Service', many ? r.services!.join(', ') : r.service], ...(r.city ? [['City', r.city] as [string, string]] : []),
        ...(r.preferred_date ? [['Preferred date', longDay(r.preferred_date) || r.preferred_date] as [string, string]] : []), ...detailRows(asks, r.details),
        ...(e?.lines.length ? [['Estimate before HST', rangeText(e.low_cents, e.high_cents)] as [string, string]] : []), ...(r.access_saved ? [['Getting in', 'Saved for the crew only'] as [string, string]] : [])];
      return (
        <Screen>
          <H1>{`Request ${r.number}`}</H1>
          <P quiet>{r.first_name ? `Thanks, ${r.first_name}. Here is where your request stands.` : 'Here is where your request stands.'}</P>
          <Card><Facts rows={rows} />{e?.lines.length ? <P quiet>{`Your written quote is the price.${e.later.length ? ` Not in this range: ${e.later.join(', ')}.` : ''}`}</P> : null}</Card>
          <P>{r.in_service_area === false && r.status === 'requested' ? 'Your address looks to be outside the area our crews cover today. We saved your request and will contact you if we can help.' : st.next}</P>
          <Photos r={r} token={token} reload={s.load} />
        </Screen>
      );
    }}</Loaded>
  );
}
