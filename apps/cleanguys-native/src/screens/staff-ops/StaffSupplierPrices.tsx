import { View } from 'react-native';
import { P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { LinkRow } from '../../ui/rows';
import type { PriceBoard, PriceCopy } from '../../api/staff-ops';
import { useGo } from '../../nav';
import { Go, ListPage, useMe } from '../staff/parts';
import { useOps } from './parts';

// The site's /staff/supplier-prices: what companies ask for the same job, side by side. A price is added, checked and confirmed
// on the website; here staff compare.
export function StaffSupplierPrices() {
  const go = useGo(); const me = useMe();
  const r = useOps<PriceBoard, PriceCopy>('sourcing', {}, 30); const items = (r.data?.items ?? []).filter((i) => !i.closed);
  return (
    <ListPage<PriceBoard['items'][number]> title={r.copy.title ?? 'Supplier prices'} sub={r.copy.app} read={r} rows={items} top={me?.role === 'admin' ? <Go title="Write to new crew companies" detail="Invite them to apply, one message at a time." onPress={() => go('AdminOutreach')} /> : undefined} empty={r.copy.empty ?? ''} keyOf={(i) => i.id}
      render={(i) => {
        const job = i.about?.href.split('/').pop();
        return (
          <View style={{ gap: space.s }}>
            <P>{i.title}</P>{i.spec ? <P quiet>{i.spec}</P> : null}
            {i.quotes.length ? i.quotes.map((q) => { const w = r.copy.lines?.[q.id]; return <P key={q.id}>{`${q.supplier}: ${w?.price ?? ''}${w?.state ? ` (${w.state})` : ''}${w?.line ? `. ${w.line}` : ''}`}</P>; }) : <P quiet>{r.copy.noQuote}</P>}
            {i.about && job ? <LinkRow title={i.about.label} onPress={() => go('StaffJob', { id: job })} /> : null}
          </View>
        );
      }} />
  );
}
