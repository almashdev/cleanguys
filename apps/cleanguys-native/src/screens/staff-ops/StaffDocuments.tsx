import { useState } from 'react';
import type { SignCopy, SignRow } from '../../api/staff-ops';
import { useGo } from '../../nav';
import { Go, ListPage } from '../staff/parts';
import { useOps } from './parts';

// The site's /staff/documents: PDFs sent to be signed. A PDF is prepared and downloaded on the website; here staff follow it,
// send a reminder and withdraw it.
export function StaffDocuments() {
  const go = useGo();
  const [q, setQ] = useState('');
  const r = useOps<SignRow[], SignCopy>('sign_docs', { q }, 30); const rows = r.data ?? [];
  return (
    <ListPage<SignRow> title={r.copy.title ?? 'Documents to sign'} sub={r.copy.app} read={r} rows={rows} search={q} onSearch={setQ} empty={q ? 'No document fits that search.' : r.copy.empty ?? ''} keyOf={(x) => x.id}
      render={(x) => <Go title={x.title} detail={`${x.number}, ${x.signers.map((s) => s.name).join(', ')}. ${r.copy.lines?.[x.id]?.line ?? ''}`} status={r.copy.lines?.[x.id]?.state} onPress={() => go('StaffDocument', { id: x.id })} />} />
  );
}
