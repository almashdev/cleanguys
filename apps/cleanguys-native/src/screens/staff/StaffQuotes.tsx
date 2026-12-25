import { useState } from 'react';
import { P } from '@almash/kit/native-app/ui';
import { dollars, n } from '../../api/staff';
import type { ScreenProps } from '../../slice';
import { useGo } from '../../nav';
import { beside } from '../../ui/split';
import { Go, ListPage, useRead, when } from './parts';
import { GuideTarget } from '../../guide-target';

// The site's /staff/quotes.
interface Row { id: string; number: string; status: string; name: string | null; service: string; total_cents: number; sent_at: string | null; expires_at: string | null; created_at: string; job_number: string | null }
const FILTERS = [['open', 'Open'], ['accepted', 'Accepted'], ['expired', 'Expired'], ['declined', 'Declined'], ['all', 'All']] as const;

function List({ params }: Partial<ScreenProps>) {
  const go = useGo();
  const [status, setStatus] = useState(FILTERS.some(([k]) => k === params?.status) ? params!.status! : 'open');
  const r = useRead<Row[]>('quotes', { status });
  const rows = r.data ?? [];
  return (
    <ListPage<Row> title="Quotes" sub="Build a quote from a lead's request. Sent quotes expire on their own, with one reminder to the client first." read={r} rows={rows}
      filters={{ options: FILTERS, value: status, onChange: setStatus }} empty="No quotes here. Open a lead and press Build the quote." keyOf={(q) => q.id}
      top={<P>{n(rows.length, 'quote')}</P>}
      render={(q) => <GuideTarget name={q.id === rows[0]?.id ? 'quote-open' : `quote-open-${q.id}`} page="/staff/quotes"><Go title={`${q.number} · ${q.name ?? 'No name'}`} status={q.status === 'pending' ? 'draft' : q.status} onPress={() => go('StaffQuote', { id: q.id })}
        detail={[q.service, q.total_cents ? dollars(q.total_cents) : 'No price yet', q.sent_at ? `sent ${when(q.sent_at)}` : null, q.status === 'sent' && q.expires_at ? `ends ${when(q.expires_at)}` : null, q.job_number ? `job ${q.job_number}` : null].filter(Boolean).join(' · ')} /></GuideTarget>} />
  );
}
export const StaffQuotes = beside({ opens: ['StaffQuote'], title: 'Quotes', icon: 'quote', empty: 'Choose a quote to see it here.' }, List);
