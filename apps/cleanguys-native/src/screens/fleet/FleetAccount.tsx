import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Button, Card, Field, H2, Note, P, Photo, Skeleton, success } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { radius, space, type, useTheme } from '@almash/kit/native-app/theme';
import { words } from '../../api';
import { clearRole } from '../../session';
import { DeleteCompany } from '../crew/DeleteCompany';
import { Problem, useLoad } from '../partners/hooks';
import { pickImage } from '../partners/media';
import { fleetAlertsOff, fleetAlertsOn } from './alerts';
import { fleet, useFleetCopy } from './data';
import { NoticeCard } from '../../ui/notices';
import { phoneText } from '../../ui/phone';
import { Title } from '../../ui/title';

/** "north-york" as "North York", for a place. */
const areaWord = (s: string) => s.split(/[_-]+/).map(words).join(' ');
const initials = (n: string) => n.trim().split(/\s+/).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join('');
const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
/** /fleet/account: logo, business name, phone, services and areas, then payouts, phone alerts and sign out. */
export function FleetAccount() {
  const { c } = useTheme(); const { copy } = useFleetCopy();
  const { data: a, err, code, loading, reload } = useLoad(() => fleet.account());
  const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [services, setServices] = useState<string[]>([]); const [areas, setAreas] = useState<string[]>([]);
  const [logo, setLogo] = useState<string | null>(null); const [logoB64, setLogoB64] = useState<string | undefined>();
  const [saving, setSaving] = useState(false); const [saved, setSaved] = useState(false); const [msg, setMsg] = useState<{ kind: 'ok' | 'bad' | 'warn'; text: string } | null>(null); const [out, setOut] = useState(false);
  useEffect(() => { if (a) { setName(a.name); setPhone(phoneText(a.phone ?? '')); setServices(a.services); setAreas(a.service_areas); setLogo(a.logo_url); } }, [a]);

  async function pickLogo() {
    const p = await pickImage('library'); if (!p.ok) { if (p.message) setMsg({ kind: 'bad', text: p.message }); return; }
    setLogoB64(p.base64); setLogo(`data:image/jpeg;base64,${p.base64}`);
  }
  async function save() {
    if (!name.trim()) { setMsg({ kind: 'bad', text: 'Add your business name.' }); return; }
    setSaving(true); setMsg(null);
    const r = await fleet.saveAccount({ name: name.trim(), phone: phone.trim(), services, service_areas: areas, ...(logoB64 ? { logo_base64: logoB64 } : {}) }); setSaving(false);
    if (r.ok) { success(); setSaved(true); setLogoB64(undefined); setTimeout(() => setSaved(false), 2000); } else setMsg({ kind: 'bad', text: r.error });
  }
  async function signOut() {
    setOut(true); await fleetAlertsOff().catch(() => {}); await fleet.signOut(); await clearRole('fleet');
    setMsg({ kind: 'ok', text: 'You are signed out of the crew portal on this phone.' });
  }
  return (
    <Screen>
      <Title>Account</Title>
      <Problem err={err} code={code} retry={reload} />
      {a === null && loading ? <Skeleton lines={5} /> : null}
      {a ? (
        <>
          <Card>
            <H2>Profile</H2>
            {logo ? <View style={{ width: 96 }}><Photo uri={logo} alt="Logo" ratio={1} /></View>
              : <View style={{ width: 96, height: 96, borderRadius: radius.inner, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="No logo yet" accessible><Text style={{ fontSize: type.h1, fontWeight: '700', color: c.text }}>{initials(name || a.name)}</Text></View>}
            <Button kind="quiet" title={logo ? 'Change the logo' : 'Choose a logo'} onPress={pickLogo} />
            <Field label="Company name" value={name} onChangeText={setName} maxLength={120} />
            <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" textContentType="telephoneNumber" maxLength={40} />
            <Field label="Email (it signs you in, so it cannot be changed here)" value={a.email} editable={false} />
          </Card>
          <Card>
            <H2>Services you do</H2>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{(copy?.services ?? []).map((s) => <Button key={s} kind={services.includes(s) ? 'primary' : 'quiet'} title={words(s.replace(/-/g, ' '))} onPress={() => setServices(toggle(services, s))} />)}</View>
          </Card>
          <Card>
            <H2>Where you work</H2>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{(copy?.areas ?? []).map((s) => <Button key={s} kind={areas.includes(s) ? 'primary' : 'quiet'} title={areaWord(s)} onPress={() => setAreas(toggle(areas, s))} />)}</View>
          </Card>
          {msg ? <Note kind={msg.kind}>{msg.text}</Note> : null}
          <Button title={saved ? 'Saved!' : 'Save'} onPress={save} busy={saving} />
          <Card>
            <H2>{copy?.copy.payoutsTitle ?? 'Payouts'}</H2>
            <P>{copy?.copy.payoutsNote ?? ''}</P>
            <P>{copy?.copy.planNote ?? ''}</P>
          </Card>
          <Card>
            <H2>Phone alerts</H2>
            <P quiet>Offers, assigned jobs and payouts, on this phone.</P>
            <Button title="Turn alerts on" onPress={async () => { const r = await fleetAlertsOn(); setMsg({ kind: r.ok ? 'ok' : 'warn', text: r.message }); }} />
            <Button kind="quiet" title="Stop alerts on this phone" onPress={async () => { await fleetAlertsOff(); setMsg({ kind: 'ok', text: 'Alerts are off for this phone.' }); }} />
          </Card>
          <NoticeCard load={fleet.notices} save={fleet.saveNotices} />
          <Button kind="quiet" title="Sign out" onPress={signOut} busy={out} />
          <DeleteCompany remove={async (confirm) => { const r = await fleet.deleteAccount(confirm); if (r.ok) { await fleetAlertsOff().catch(() => {}); await clearRole('fleet'); } return r; }} />
        </>
      ) : null}
    </Screen>
  );
}
