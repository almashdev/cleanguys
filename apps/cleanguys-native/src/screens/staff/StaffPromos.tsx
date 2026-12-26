import { View } from 'react-native';
import { space } from '@almash/kit/native-app/theme';
import { P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { dollars } from '../../api/staff';
import { ActForm, Page, Pill, Section, useRead } from './parts';

// The site's /staff/promos (Admin): seasonal codes clients or Sales put on a quote. A code counts as used when its
// quote is booked.
interface Code { code: string; label: string; percent_bps: number | null; amount_cents: number | null; starts_on: string | null; ends_on: string | null; max_uses: number | null; max_cents: number | null; once_per_client: boolean; uses: number; active: boolean }

export function StaffPromos() {
  const r = useRead<Code[]>('promos'); const rows = r.data ?? [];
  return (
    <Page title="Promo codes" sub="Percent or dollars off a quote, between two dates, with an optional limit of uses. Prize game codes work on quotes too." {...r}>
      <Section title="Add or change a code" i={0}>
        <ActForm name="savePromo" label="Save the code" onDone={r.reload} fields={[
          { k: 'code', label: 'Code', max: 20, need: 'the code' }, { k: 'label', label: 'Name clients see', max: 60, placeholder: '10% off spring cleaning' },
          { k: 'percent', label: 'Percent off', type: 'money' }, { k: 'amount', label: 'Or dollars off', type: 'money' },
          { k: 'starts_on', label: 'From', type: 'date' }, { k: 'ends_on', label: 'Until', type: 'date' }, { k: 'max_uses', label: 'Uses (optional)', type: 'int' },
          { k: 'active', label: 'State', type: 'select', options: [['on', 'On'], ['off', 'Off']] }]} />
      </Section>
      <Section title="Codes" i={1}>
        {rows.length ? rows.map((c) => <View key={c.code} style={{ gap: space.xs }}><P>{`${c.code} · ${c.label} · ${c.percent_bps ? `${c.percent_bps / 100}% off` : `${dollars(c.amount_cents)} off`}${c.starts_on || c.ends_on ? ` · ${c.starts_on ?? 'now'} to ${c.ends_on ?? 'open'}` : ''} · used ${c.uses}${c.max_uses ? ` of ${c.max_uses}` : ''}${c.max_cents ? ` · at most ${dollars(c.max_cents)}` : ''}${c.once_per_client ? ' · once a client' : ''}`}</P><Pill value={c.active ? 'on' : 'off'} /></View>) : <Empty title="No code yet." />}
      </Section>
    </Page>
  );
}
