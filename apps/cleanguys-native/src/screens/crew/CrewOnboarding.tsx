import { useState } from 'react';
import { phoneText } from '../../ui/phone';
import { Badge, Button, Card, Field, H2, P, Photo } from '@almash/kit/native-app/ui';
import { Lined, LinkRow } from '../../ui/rows';
import { isDay, longDay, missing, type Account } from '../../api/crew';
import { words } from '../../api';
import { uploads, useArrived } from '../../uploads';
import { chooseFile, usePrivatePhoto } from './files';
import { useOpenPath } from './links';
import { Missing, PageList, Result, Tick, crewApi, useAct, useLoad, Waiting } from './parts';
import { AddressField } from '../../ui/address';
import { Title } from '../../ui/title';
import { DateField } from '../../ui/fields';
import { torontoToday } from '../../ui/month';

const docLabel = (k: string) => (k === 'wsib' ? 'WSIB proof' : 'Insurance proof');
function DocShot({ k, alt }: { k: string; alt: string }) {
  const p = usePrivatePhoto(k);
  return p.uri ? <Photo uri={p.uri} alt={alt} ratio={4 / 3} /> : p.pdf ? <P quiet>A PDF is on file.</P> : null;
}

export function Details({ d, done }: { d: Account; done: () => void }) {
  const c = d.company; const a = useAct();
  const [f, setF] = useState({ legal_name: c.legal_name ?? '', contact_name: c.contact_name ?? '', business_number: c.business_number ?? '', phone: c.phone ? phoneText(c.phone) : '', address: c.address ?? '', city: c.city ?? '', postal: c.postal ?? '' });
  const [services, setServices] = useState<string[]>(c.services); const [areas, setAreas] = useState<string[]>(c.areas);
  const toggle = (list: string[], set: (v: string[]) => void, v: string) => set(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const miss = missing([['your legal business name', f.legal_name], ['the contact person', f.contact_name], ['your phone', f.phone], ['the business address', f.address], ['the city', f.city]]);
  const key = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  return (
    <Card><H2>{d.copy.detailsTitle ?? ''}</H2>
      <Field label="Legal business name" value={f.legal_name} onChangeText={key('legal_name')} maxLength={160} />
      <Field label="Contact person" value={f.contact_name} onChangeText={key('contact_name')} maxLength={120} autoComplete="name" />
      <Field label="Business number (optional)" value={f.business_number} onChangeText={key('business_number')} maxLength={20} placeholder="123456789RT0001" autoCapitalize="characters" />
      <Field label="Phone" value={f.phone} onChangeText={key('phone')} keyboardType="phone-pad" autoComplete="tel" />
      <AddressField label="Business address" value={f.address} onChange={key('address')} onPick={(x) => setF((o) => ({ ...o, address: x.line, city: x.city ?? o.city, postal: x.postal ?? o.postal }))} />
      <Field label="City" value={f.city} onChangeText={key('city')} maxLength={80} />
      <Field label="Postal code" value={f.postal} onChangeText={key('postal')} maxLength={10} autoComplete="postal-code" autoCapitalize="characters" />
      <P>Services you do</P>{d.options.services.map((s) => <Tick key={s.slug} label={s.name} on={services.includes(s.slug)} onChange={() => toggle(services, setServices, s.slug)} />)}
      <P>Areas you work in</P>{d.options.areas.map((s) => <Tick key={s.slug} label={s.name} on={areas.includes(s.slug)} onChange={() => toggle(areas, setAreas, s.slug)} />)}
      <Missing list={miss} />
      <Button title="Save the details" disabled={miss.length > 0} busy={a.busy === 'save'} onPress={() => a.run('save', () => crewApi.saveProfile({ ...f, services, areas }), done)} />
      <Result ok={a.ok} bad={a.bad} />
    </Card>
  );
}

function Proof({ kind, company, done }: { kind: 'insurance' | 'wsib'; company: string; done: () => void }) {
  const a = useAct(); const [exp, setExp] = useState(''); const [msg, setMsg] = useState<string | null>(null);
  const group = `document:${company}:${kind}`; useArrived(group, done);
  const file = uploads.group(group)[0];
  // a paper about the person: one file, never kept on the phone after it is sent
  const o = { group, sender: 'crewFile', args: { role: 'crew', kind }, keep: false, max: 1, maxMb: 15 };
  const pick = async (from: 'camera' | 'library' | 'file') => setMsg(from === 'file' ? await chooseFile(o) : await uploads.pick(from, o));
  const miss = [...(isDay(exp) ? [] : ['the day it expires']), ...(file ? [] : ['the file'])];
  const send = () => {
    if (uploads.unsent(group)) { setMsg(uploads.finishWhenSent({ group, kind: 'document', args: { role: 'crew', kind, expires_on: exp }, label: docLabel(kind), href: '/subcontractor/onboarding', keep: false }) ? 'Saves by itself when the file arrives. You can carry on.' : uploads.words.signIn); return; }
    a.run('up', () => crewApi.sentDocument(kind, exp, String(uploads.results(group)[0]?.upload ?? '')), () => { uploads.clear(group); setExp(''); setMsg(null); done(); });
  };
  return (
    <Card><H2>{kind === 'wsib' ? 'Upload the WSIB proof' : 'Upload the insurance proof'}</H2>
      {file ? <><P quiet>{file.state === 'refused' ? file.error ?? '' : file.state === 'done' ? 'The file is sent. Press Upload to save it.' : 'Your file is on its way.'}</P>
        {file.state === 'refused' ? <Button kind="quiet" title="Retry" onPress={() => uploads.retry(file.id)} /> : null}<Button kind="quiet" title="Take it off" onPress={() => uploads.remove(file.id)} /></>
        : <><Button kind="quiet" title="Take a photo" onPress={() => pick('camera')} /><Button kind="quiet" title="Choose from your photos" onPress={() => pick('library')} /><Button kind="quiet" title="Choose a PDF or file" onPress={() => pick('file')} /></>}
      {msg ? <P>{msg}</P> : null}
      <DateField label="Expires on" value={exp} onChange={setExp} min={torontoToday()} far />
      <Missing list={miss} />
      <Button title={kind === 'wsib' ? 'Upload the WSIB proof' : 'Upload the insurance proof'} disabled={miss.length > 0 || file?.state === 'refused'} busy={a.busy === 'up'} onPress={send} />
      <Result ok={a.ok} bad={a.bad} />
    </Card>
  );
}

export function Bank({ d, done }: { d: Account; done: () => void }) {
  const a = useAct(); const [f, setF] = useState({ holder: '', institution_no: '', transit_no: '', account_no: '' });
  const digits = (v: string, n: number) => v.replace(/\D/g, '').slice(0, n);
  const miss = [...(f.holder.trim().length >= 2 ? [] : ['the name on the account']), ...(/^\d{3}$/.test(f.institution_no) ? [] : ['the institution number (3 digits)']), ...(/^\d{5}$/.test(f.transit_no) ? [] : ['the transit number (5 digits)']), ...(/^\d{7,12}$/.test(f.account_no.replace(/\D/g, '')) ? [] : ['the account number (7 to 12 digits)'])];
  return (
    <Card><H2>{d.copy.bankTitle ?? ''}</H2><P quiet>{d.copy.bank}</P>
      {d.approved ? <>
        <Field label="Name on the account" value={f.holder} onChangeText={(v) => setF({ ...f, holder: v })} maxLength={120} />
        <Field label="Institution number (3 digits)" value={f.institution_no} onChangeText={(v) => setF({ ...f, institution_no: digits(v, 3) })} inputMode="numeric" />
        <Field label="Transit number (5 digits)" value={f.transit_no} onChangeText={(v) => setF({ ...f, transit_no: digits(v, 5) })} inputMode="numeric" />
        <Field label="Account number (7 to 12 digits)" value={f.account_no} onChangeText={(v) => setF({ ...f, account_no: digits(v, 12) })} inputMode="numeric" autoComplete="off" secureTextEntry />
        <Missing list={miss} />
        <Button title={d.bank ? 'Replace the bank account' : 'Save the bank account'} disabled={miss.length > 0} busy={a.busy === 'bank'} onPress={() => a.run('bank', () => crewApi.saveBank(f), async () => { setF({ holder: '', institution_no: '', transit_no: '', account_no: '' }); done(); })} />
      </> : <P>{d.copy.bankClosed}</P>}
      <P quiet>{d.copy.bankNote}</P><Result ok={a.ok} bad={a.bad} />
    </Card>
  );
}

/** Account (/subcontractor/onboarding): steps, business details, insurance and WSIB proof, payout bank account, the agreement. */
export function CrewOnboarding() {
  const { data: d, err, offline, reload } = useLoad(() => crewApi.account());
  const a = useAct(); const openPath = useOpenPath(); const [note, setNote] = useState<string | null>(null);
  if (!d) return <PageList items={[<Waiting key="w" err={err} offline={offline} retry={reload} />]} onRefresh={reload} />;
  const c = d.copy;
  const items = [
    <Title key="t">{c.title}</Title>, <P key="s" quiet>{c.sub}</P>,
    ...(d.company.agreement_signed_at ? [<Badge key="sg" kind="ok">{c.signed ?? 'Signed'}</Badge>] : []),
    <Card key="steps"><Lined>{Object.entries(d.steps).map(([k, ok]) => <LinkRow key={k} icon={ok ? 'check' : 'todo'} title={d.step_labels[k] ?? k} trailing={ok ? 'Done' : 'To do'} />)}</Lined></Card>,
    ...(d.call ? [<Card key="call"><P>{d.call.when ? `We call you on ${d.call.when}` : 'Questions about joining? Book a call and we call you at a time you choose.'}</P><Button kind="quiet" title={d.call.when ? 'Move or cancel the call' : 'Book a call'} onPress={() => { openPath(d.call!.url); }} /></Card>] : []),
    <Details key="details" d={d} done={reload} />,
    <Card key="docs"><H2>{c.docsTitle ?? ''}</H2><P quiet>{c.docsText}</P>
      {d.documents.length ? d.documents.map((x) => <Card key={x.id}><P>{docLabel(x.kind)} · expires {longDay(x.expires_on)} · {words(x.status)}{x.note ? ` · ${x.note}` : ''}</P>{x.key ? <DocShot k={x.key} alt={docLabel(x.kind)} /> : null}</Card>) : <P quiet>{c.docsEmpty}</P>}
    </Card>,
    ...(d.approved ? [<Proof key="ins" kind="insurance" company={d.company.id} done={reload} />, <Proof key="wsib" kind="wsib" company={d.company.id} done={reload} />] : [<P key="dc">{c.docsClosed}</P>]),
    <Bank key="bank" d={d} done={reload} />,
    ...(d.pay_terms ? [<Card key="pay"><H2>{c.payTitle ?? ''}</H2>{d.pay_terms.words.map((w) => <P key={w}>{w}</P>)}{c.paySoFar ? <P quiet>{c.paySoFar}</P> : null}</Card>] : []),
    <Card key="agr"><H2>{c.agreementTitle ?? ''}</H2>
      {d.company.agreement_signed_at && !c.again ? <P>{c.agreementSigned}</P> : d.approved ? <>{c.again ? <P>{c.again}</P> : null}<P quiet>{c.again ? c.againStays : c.agreementText}</P>
        <Button title={(c.again ? c.againButton : c.agreementButton) ?? ''} busy={a.busy === 'agr'} onPress={() => a.run('agr', () => crewApi.startAgreement(), (r) => { if (!openPath(`/sign/${(r as { token: string }).token}`)) setNote('The agreement is ready, but the signing screen is not in this version of the app. Update the app and press the button again.'); })} />
        {note ? <P quiet>{note}</P> : null}</> : <P>{c.bankClosed}</P>}
      <Result ok={null} bad={a.bad} />
    </Card>
  ];
  return <PageList items={items} onRefresh={reload} />;
}
