import { useState } from 'react';
import { Button, Card, Field, H2, Note, P } from '@almash/kit/native-app/ui';

/** "Delete our account" for a crew company, on the Crew and the Fleet account pages (App Store rule 5.1.1(v)). The server
 *  says why when it refuses: a job still booked, or a payout on its way. */
export function DeleteCompany({ remove }: { remove: (confirm: string) => Promise<{ ok: true } | { ok: false; error: string }> }) {
  const [confirm, setConfirm] = useState(''); const [busy, setBusy] = useState(false); const [why, setWhy] = useState<string | null>(null);
  async function go() {
    setBusy(true); setWhy(null);
    const r = await remove(confirm); setBusy(false);
    if (!r.ok) setWhy(r.error);
  }
  return (
    <Card>
      <H2>Delete our account</H2>
      <P>Your company details, documents and bank account are erased and everyone is signed out. Records of jobs and payouts stay for tax law. You cannot delete while a job is booked or a payout is on its way.</P>
      <Field label="Type DELETE to confirm" value={confirm} onChangeText={setConfirm} autoCapitalize="characters" autoComplete="off" />
      {why ? <Note kind="bad">{why}</Note> : null}
      <Button kind="quiet" title="Delete our account" busy={busy} onPress={go} />
    </Card>
  );
}
