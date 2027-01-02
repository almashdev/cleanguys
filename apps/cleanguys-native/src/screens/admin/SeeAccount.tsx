import { useState } from 'react';
import { Button, Note } from '@almash/kit/native-app/ui';
import { startLook } from '../../session';
import { admin } from './parts';

/** An Admin opens a client's or a crew company's account to look at it (the site's "See their account"): read only, with an end, in the audit log. */
export function SeeAccount({ kind, id, name }: { kind: 'client' | 'crew'; id: string; name: string }) {
  const [busy, setBusy] = useState(false), [said, setSaid] = useState<string | null>(null);
  async function see() {
    setBusy(true); setSaid(null);
    const r = await admin.see(kind, id);
    setBusy(false);
    if (r.ok) startLook(r.data.look); else setSaid(r.error);
  }
  return <><Button kind="quiet" title="See their account" label={`See the account of ${name}`} busy={busy} onPress={see} />{said ? <Note kind="bad">{said}</Note> : null}</>;
}
