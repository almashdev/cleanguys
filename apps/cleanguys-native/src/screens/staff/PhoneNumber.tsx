import { useState } from 'react';
import { Linking, View } from 'react-native';
import { Button, Note, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { covered, phoneText } from '../../ui/phone';
import { staff } from './parts';

export type NumberKind = 'lead' | 'quote' | 'job' | 'crew' | 'client' | 'partner' | 'chat' | 'text' | 'crew_lead' | 'meeting';
/** A phone number on a staff screen, as the site's features/staff/Phone: one the role reads opens the phone; a covered one has a press that
 *  shows it (the audit log keeps the press) and one that calls it on the shared line without showing it. */
export function PhoneNumber({ value, kind, id, n = 0, none = 'Not given' }: { value: string | null | undefined; kind: NumberKind; id: string; n?: number; none?: string }) {
  const [shown, setShown] = useState<string | null>(null), [said, setSaid] = useState<string | null>(null), [busy, setBusy] = useState('');
  if (!value) return <P quiet>{none}</P>;
  const open = covered(value) ? shown : value;
  if (open) return <Button kind="quiet" title={phoneText(open)} onPress={() => Linking.openURL(`tel:${open}`)} />;
  async function show() {
    setBusy('show'); setSaid(null); const r = await staff.showNumber(kind, id); setBusy('');
    if (r.ok) setShown(r.data.numbers[n]?.phone ?? r.data.numbers[0]?.phone ?? null); else setSaid(r.error);
  }
  async function call() {
    setBusy('call'); setSaid(null); const r = await staff.call(kind, id, n); setBusy('');
    if (r.ok) Linking.openURL(r.data.url); else setSaid(r.error);
  }
  return (
    <View style={{ gap: space.s }}>
      <View accessible accessibilityLabel={/\d/.test(value) ? `Phone number covered, ends in ${value.slice(-4)}` : 'Phone number covered'}><P>{value}</P></View>
      {/\d/.test(value) ? <Button kind="quiet" title="Show number" busy={busy === 'show'} onPress={show} /> : null}
      <Button kind="quiet" title="Call" busy={busy === 'call'} onPress={call} />
      {said ? <Note kind="bad">{said}</Note> : null}
    </View>);
}
