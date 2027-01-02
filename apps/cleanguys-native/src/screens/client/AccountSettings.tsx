import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Field, H2, P } from '@almash/kit/native-app/ui';
import { clearRole } from '../../session';
import { Check, Form, Loaded, Msg, cl, useAct, useLoad } from './parts';
import { PickField } from '../../ui/fields';
import { NoticeCard } from '../../ui/notices';
import { phoneText } from '../../ui/phone';
import { AddressField } from '../../ui/address';
import { Title } from '../../ui/title';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const two = (n: number) => String(n).padStart(2, '0');

/** Settings: your details and text choice, and delete my account (the website's /account/settings). */
export function AccountSettings() {
  const s = useLoad(cl.account); const save = useAct(); const del = useAct();
  const [f, setF] = useState({ name: '', phone: '', address: '', city: '', texts_on: true, birthday: '' }); const [confirm, setConfirm] = useState('');
  useEffect(() => { const c = s.data?.customer; if (c) setF({ name: c.name ?? '', phone: phoneText(c.phone ?? ''), address: c.address ?? '', city: c.city ?? '', texts_on: c.texts_on ?? true, birthday: c.birthday ?? '' }); }, [s.data]);
  const set = (k: 'name' | 'phone' | 'address' | 'city' | 'birthday') => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const [month = '', day = ''] = f.birthday.split('-');
  return (
    <Loaded s={s}>{(a) => (
      <Form>
        <Title>Settings</Title>
        <Card>
          <H2>Your details</H2>
          <Field label="Name" value={f.name} onChangeText={set('name')} maxLength={120} autoComplete="name" textContentType="name" />
          <Field label="Mobile phone" value={f.phone} onChangeText={set('phone')} keyboardType="phone-pad" autoComplete="tel" textContentType="telephoneNumber" />
          <Check on={f.texts_on} onChange={(v) => setF((x) => ({ ...x, texts_on: v }))}>Text me when it is urgent. A card that did not go through, your crew on the way, your job done. Emails always come.</Check>
          <AddressField label="Address" value={f.address} onChange={set('address')} onPick={(x) => setF((o) => ({ ...o, address: x.line, city: x.city ?? o.city }))} />
          <Field label="City" value={f.city} onChangeText={set('city')} maxLength={80} textContentType="addressCity" />
          {a.rewards?.birthday_percent || a.customer?.birthday ? <View style={{ gap: 8 }}>
            <PickField label="Birthday month (optional)" value={month} options={[['', 'None'], ...MONTHS.map((m, i) => [two(i + 1), m] as [string, string])]} onChange={(v) => set('birthday')(v ? `${v}-${day}` : '')} />
            {month ? <PickField label="Birthday day" value={day} options={Array.from({ length: 31 }, (_, i) => [two(i + 1), String(i + 1)] as [string, string])} onChange={(v) => set('birthday')(`${month}-${v}`)} /> : null}
          </View> : null}
          <Msg m={save.msg} />
          <Button title="Save" busy={save.busy} onPress={() => month && !day ? save.say('Choose the day of your birthday too.') : save.run(() => cl.profile(f), s.load)} />
        </Card>
        <NoticeCard load={cl.notices} save={cl.saveNotices} again={a} />
        <Card>
          <H2>Delete my account</H2>
          <P>Your name, phone and address are removed and your sign-in is closed. Records of paid work stay for tax law, with your email only. You cannot delete while a job is booked or an invoice is open.</P>
          <Field label="Type DELETE to confirm" value={confirm} onChangeText={setConfirm} autoCapitalize="characters" autoComplete="off" />
          <Msg m={del.msg} />
          <Button kind="quiet" title="Delete my account" busy={del.busy} onPress={() => del.run(() => cl.deleteAccount(confirm), async () => { await clearRole('client'); }, () => 'Your account is deleted. Open the Account tab and tap Sign out to finish.')} />
        </Card>
      </Form>
    )}</Loaded>
  );
}
