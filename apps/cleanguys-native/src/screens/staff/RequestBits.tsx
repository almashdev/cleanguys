import { View } from 'react-native';
import { P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { detailRows, rangeText, type Details, type Estimate } from '../../api/client';
import { cl, useLoad } from '../client/parts';
import { Facts, FilePhoto, Lines } from './parts';

/** What a client told us beside the contact details, as the site shows it on a lead and on its quote: the services, the answers about
 *  the property, the range the client saw, the photos, and that there are access notes (what they say is for the crew only). */
export interface RequestInfo { services: string[]; details: Details; estimate: Estimate | null; photos: string[]; has_access_notes: boolean }
export function RequestBits({ r }: { r: RequestInfo }) {
  const o = useLoad(cl.quoteOptions); const e = r.estimate;
  return (
    <View style={{ gap: space.m }}>
      <Facts rows={[
        [r.services.length > 1 ? 'Services' : 'Service', <Lines key="s" items={r.services} />], ...detailRows(o.data?.asks ?? [], r.details),
        ...(e?.lines.length ? [['Range the client saw', `${rangeText(e.low_cents, e.high_cents)} before HST${e.later.length ? `, without ${e.later.join(', ')}` : ''}`] as [string, string]] : []),
        ...(r.has_access_notes ? [['Access notes', 'Saved. Only the crew with the job sees them.'] as [string, string]] : [])]} />
      {r.photos.length ? <><P quiet>Photos from the client</P><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{r.photos.map((k, i) => <View key={k} style={{ flexBasis: 140, flexGrow: 1, maxWidth: 240 }}><FilePhoto fileKey={k} alt={`Client photo ${i + 1}`} /></View>)}</View></> : null}
    </View>
  );
}
