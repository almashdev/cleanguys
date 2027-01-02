import { useState } from 'react';
import { View } from 'react-native';
import { LinkRow } from '../../ui/rows';
import { phoneText } from '../../ui/phone';
import { ListPage } from '../staff/parts';
import { useAdminRead, type Copy } from './parts';
import { SeeAccount } from './SeeAccount';
import { shortDay } from '../../ui/month';

// The site's /admin/customers: every client, newest first, with a search by name, email, phone or city.
interface Customer { id: string; name: string | null; email: string; phone: string | null; city: string | null; is_commercial: boolean; company_name: string | null; created_at: string }

export function AdminCustomers() {
  const r = useAdminRead<{ rows: Customer[]; copy: Copy }>('customers'); const C = r.data?.copy ?? ({} as Copy);
  const [q, setQ] = useState('');
  const t = q.toLowerCase();
  const rows = (r.data?.rows ?? []).filter((c) => !t || [c.name, c.email, c.phone, c.city, c.company_name].some((x) => (x ?? '').toLowerCase().includes(t)));
  return (
    <ListPage<Customer> title={C.title ?? 'Customers'} read={r} rows={rows} keyOf={(c) => c.id} empty={C.empty ?? ''} search={q} onSearch={setQ}
      render={(c) => <View><LinkRow title={c.name ?? C.notSet} trailing={c.is_commercial ? `${C.commercial}${c.company_name ? ` · ${c.company_name}` : ''}` : C.residential}
        detail={[c.email, c.phone ? phoneText(c.phone) : C.notSet, c.city ?? C.notSet, `${C.cols?.joined}: ${shortDay(c.created_at)}`].join(' · ')} /><SeeAccount kind="client" id={c.id} name={c.name ?? c.email} /></View>} />
  );
}
