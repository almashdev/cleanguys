import { View } from 'react-native';
import { Badge, Card, H2, P } from '@almash/kit/native-app/ui';
import { words } from '../../api';
import { cad } from '../../api/admin';
import { space } from '@almash/kit/native-app/theme';
import { ListPage } from '../staff/parts';
import { AdminForm, useAdminRead, type Copy } from './parts';

// The site's /admin/services: the services on the website. Change a price, its unit and whether the website offers it.
interface Service { id: string; name: string; description: string | null; base_price_cad: number | null; unit: string | null; active: boolean }
interface Data { rows: Service[]; copy: Copy }

export function AdminServices() {
  const r = useAdminRead<Data>('services'); const C = r.data?.copy ?? ({} as Copy); const cols = C.cols ?? {};
  return (
    <ListPage<Service> title={C.title ?? 'Services'} read={r} rows={r.data?.rows ?? []} keyOf={(s) => s.id} empty={C.empty ?? ''}
      render={(s) => (
        <View style={{ gap: space.s }}>
          <P>{[s.name, s.base_price_cad ? cad(s.base_price_cad) : C.notSet, words(s.unit ?? '')].filter(Boolean).join(' · ')}</P>
          <Badge kind={s.active ? 'ok' : 'warn'}>{s.active ? C.active : C.inactive}</Badge>
          <AdminForm name="serviceSave" label={C.save ?? 'Save'} kind="quiet" keep hidden={{ id: s.id }} onDone={r.reload} fields={[
            { k: 'base_price_cad', label: C.basePrice, type: 'money', init: s.base_price_cad == null ? '' : String(s.base_price_cad) },
            { k: 'unit', label: C.unit, init: s.unit ?? '', max: 40 }, { k: 'active', label: cols.active, type: 'switch', init: s.active }]} />
        </View>
      )} />
  );
}
