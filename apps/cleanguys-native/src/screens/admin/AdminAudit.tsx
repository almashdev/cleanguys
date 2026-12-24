import { useState } from 'react';
import { Row } from '@almash/kit/native-app/ui';
import { Empty, LinkRow } from '../../ui/rows';
import { words } from '../../api';
import { spaced } from '../../api/admin';
import { Page, Section, when } from '../staff/parts';
import { useAdminRead, type Copy } from './parts';

// The site's /admin/audit: every staff action, sign-in and setting change, newest first, for everyone or one person.
interface Entry { id: number; at: string; actor: string; action: string; subject: string | null }
interface Person { id: string; name: string; role: string; active: boolean; last_sign_in_at: string | null }

/** What an entry is about: its words, or the first part of a long id (nobody reads the rest). */
const ref = (s: string | null) => (!s ? '' : /^[0-9a-f]{8}-[0-9a-f-]{27}$/.test(s) ? `ref ${s.slice(0, 8)}` : spaced(s));

export function AdminAudit({ params }: { params?: Record<string, string> }) {
  const [actor, setActor] = useState(params?.actor ?? '');
  const r = useAdminRead<{ rows: Entry[]; people: Person[]; copy: Copy }>('audit', actor ? { actor } : {}); const d = r.data; const C = d?.copy ?? ({} as Copy);
  return (
    <Page title={C.title ?? 'Audit log'} sub={C.sub} {...r}>
      {d ? <>
        <Section title={C.people} i={0}>
          <Row title={C.everyone} trailing={actor ? undefined : '✓'} onPress={() => setActor('')} />
          {d.people.map((p) => <Row key={p.id} title={p.name} trailing={actor === p.id ? '✓' : undefined} onPress={() => setActor(p.id)}
            detail={`${p.role}${p.active ? '' : ` · ${C.ended}`}${p.last_sign_in_at ? ` · ${C.lastSignIn} ${when(p.last_sign_in_at)}` : ''}`} />)}
        </Section>
        <Section title={`${d.rows.length} ${C.latest}`} i={1}>
          {d.rows.length === 0 ? <Empty title={C.empty} /> : d.rows.map((e) => <LinkRow key={e.id} title={words(e.action)} detail={[e.actor, when(e.at), ref(e.subject)].filter(Boolean).join(' · ')} />)}
        </Section>
      </> : null}
    </Page>
  );
}
