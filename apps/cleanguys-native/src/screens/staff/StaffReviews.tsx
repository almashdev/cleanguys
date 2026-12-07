import { useState } from 'react';
import { View } from 'react-native';
import { Button, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import type { ScreenProps } from '../../slice';
import { useGo } from '../../nav';
import { Go, ListPage, Tiles, useRead, when } from './parts';

// The site's /staff/reviews: what clients rated, newest first. A low rating has already raised a quality flag for Dispatch.
interface R { average: number | null; count: number; asked: number; rows: Array<{ job_id: string; job_number: string; stars: number; note: string | null; crew: string | null; at: string }> }

export function StaffReviews({ params }: Partial<ScreenProps>) {
  const go = useGo();
  const [low, setLow] = useState(params?.low === '1');
  const r = useRead<R>('reviews', low ? { max_stars: 2 } : {});
  const v = r.data;
  return (
    <ListPage title="Reviews" sub="What clients said about their jobs. Each client is asked once, a day after the job is done." read={r} rows={v?.rows ?? []}
      top={v ? <><Tiles items={[{ label: 'Average rating', value: v.average ?? 'None yet' }, { label: 'Reviews', value: v.count }, { label: 'Asked', value: v.asked }]} />
        <P>{low ? 'Low ratings (1 or 2 stars)' : 'Newest first'}</P><Button kind="quiet" title={low ? 'Show all' : 'Show low ratings only'} onPress={() => setLow(!low)} /></> : null}
      empty="No reviews yet." keyOf={(x) => `${x.job_id}-${x.at}`}
      render={(x) => (
        <View style={{ gap: space.xs, paddingBottom: space.m }}>
          <Go title={`${'★'.repeat(x.stars)}${'☆'.repeat(5 - x.stars)} ${x.job_number}`} detail={[x.crew, when(x.at)].filter(Boolean).join(' · ')} onPress={() => go('StaffJob', { id: x.job_id })} />
          {x.note ? <P>{x.note}</P> : null}
        </View>
      )} />
  );
}
