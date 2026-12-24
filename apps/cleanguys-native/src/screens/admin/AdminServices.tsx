import { View } from 'react-native';
import { Badge, Card, H2, P } from '@almash/kit/native-app/ui';
import { words } from '../../api';
import { space } from '@almash/kit/native-app/theme';
import { ListPage } from '../staff/parts';
import { AdminForm, useAdminRead, type Copy } from './parts';

// The site's /admin/services: the services catalog. Add a service, or change one's name, price, unit and whether it is active.
interface Service { id: string; name: string; description: string | null; base_price_cad: number | null; unit: string | null; active: boolean }
interface Data { rows: Service[]; units: string[]; copy: Copy }

export function AdminServices() {
  const r = useAdminRead<Data>('services'); const C = r.data?.copy ?? ({} as Copy); const cols = C.cols ?? {};
  const units = (r.data?.units ?? []).map((u) => [u, u] as const);
  return (
    <ListPage<Service> title={C.title ?? 'Services Catalog'} read={r} rows={r.data?.rows ?? []} keyOf={(s) => s.id} empty=""
      top={r.data ? <Card>
        <H2>{C.newTitle ?? ''}</H2>
        <AdminForm name="serviceCreate" label={C.add} onDone={r.reload} fields={[{ k: 'name', label: C.name, need: 'the name', max: 120 }, { k: 'base_price_cad', label: C.basePrice, type: 'money' },
          { k: 'unit', label: cols.unit, type: 'select', options: units }, { k: 'description', label: C.description, max: 1000 }]} />
      </Card> : undefined}
      render={(s) => (
        <View style={{ gap: space.s }}>
          <P>{`${s.name} · ${s.base_price_cad ? `$${s.base_price_cad}` : C.notSet} · ${words(s.unit ?? '')}`}</P>
          <Badge kind={s.active ? 'ok' : 'warn'}>{s.active ? C.active : C.inactive}</Badge>
          <AdminForm name="serviceSave" label={C.save ?? 'Save'} kind="quiet" keep hidden={{ id: s.id }} onDone={r.reload} fields={[
            { k: 'name', label: cols.name, init: s.name, need: 'the name', max: 120 }, { k: 'base_price_cad', label: cols.price, type: 'money', init: s.base_price_cad == null ? '' : String(s.base_price_cad) },
            { k: 'unit', label: cols.unit, type: 'select', options: units, init: s.unit ?? 'per_visit' }, { k: 'active', label: cols.active, type: 'switch', init: s.active }]} />
        </View>
      )} />
  );
}
