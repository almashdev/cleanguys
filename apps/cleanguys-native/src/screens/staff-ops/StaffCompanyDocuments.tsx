import { stop } from '@almash/kit/time';
import { useState } from 'react';
import { View } from 'react-native';
import { Done } from '@almash/kit/native-app/Done';
import { Button, Card, Field, Note, P, Photo } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import { daysWords, endingWords, type CompanyDoc } from '../../api/staff-ops';
import { openFile, type FileData } from '../../open-file';
import { Page, Section, Pill, useMe, when, type F } from '../staff/parts';
import { chooseDoc, ops, OpsForm, useOps } from './parts';

// The site's /staff/company-documents (Admin only): the company's own papers, every version kept. A document with an end
// date tells the Admins 30 days, 7 days and on the day before it ends.
type Copy = Record<string, string> & { kinds?: Array<[string, string]> };
const fieldsOf = (kinds: Array<[string, string]>, r?: CompanyDoc): F[] => [
  { k: 'title', label: 'Title', init: r?.title ?? '', max: 120, need: 'the title' }, { k: 'kind', label: 'Kind', type: 'select', options: kinds, init: r?.kind ?? 'other' },
  { k: 'expires_on', label: 'Ends on (optional)', type: 'date', init: r?.expires_on ?? '' }, { k: 'notes', label: 'Notes (optional)', init: r?.notes ?? '', max: 2000 }];

/** The file of one version: an image shows here, a PDF opens in the phone's viewer. */
function Download({ id, label }: { id: string; label: string }) {
  const [busy, setBusy] = useState(false); const [bad, setBad] = useState<string | null>(null); const [img, setImg] = useState<string | null>(null);
  async function go() {
    setBusy(true); setBad(null);
    const r = await ops.docs<FileData>({ op: 'file', id });
    if (!r.ok) { setBusy(false); setBad(r.error); return; }
    const o = await openFile(r.data); setBusy(false); setImg(o.image); setBad(o.error);
  }
  return <View style={{ gap: space.s }}><Button kind="quiet" title={label} busy={busy} onPress={go} />{bad ? <Note kind="bad">{bad}</Note> : null}{img ? <Photo uri={img} alt="Document" /> : null}</View>;
}

/** A new version: choose the file on the phone, say what changed, send. */
function NewVersion({ id, onDone }: { id: string; onDone: () => void }) {
  const [file, setFile] = useState<string | null>(null); const [note, setNote] = useState(''); const [busy, setBusy] = useState(false); const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function pick() { const f = await chooseDoc(); if (!f) return; if ('error' in f) setMsg({ ok: false, text: f.error }); else { setFile(f.data); setMsg(null); } }
  async function send() {
    if (!file) { setMsg({ ok: false, text: 'Choose a PDF, PNG or JPEG file first.' }); return; }
    setBusy(true); setMsg(null);
    const r = await ops.docs<{ message: string }>({ op: 'add', document: id, data: file, note }); setBusy(false);
    if (!r.ok) { setMsg({ ok: false, text: r.error }); return; }
    setMsg({ ok: true, text: r.data.message }); setFile(null); setNote(''); onDone();
  }
  return (
    <View style={{ gap: space.m }}>
      <Button kind="quiet" title={file ? 'File chosen: choose another' : 'Choose a file (PDF, PNG or JPEG)'} onPress={pick} />
      <Field label="What changed (optional)" value={note} onChangeText={setNote} maxLength={500} />
      <Button title="Add as new version" busy={busy} onPress={send} />
      {msg?.ok ? <Done>{msg.text}</Done> : msg ? <Note kind="bad">{msg.text}</Note> : null}
    </View>
  );
}

export function StaffCompanyDocuments() {
  const me = useMe(); const admin = me?.role === 'admin';
  const r = useOps<{ rows: CompanyDoc[] }, Copy>('company_documents', {}, 0, admin); const rows = r.data?.rows ?? []; const kinds = r.copy.kinds ?? [];
  const kind = (k: string) => kinds.find(([x]) => x === k)?.[1] ?? k; const banner = endingWords(rows);
  if (me && !admin) return <Page title="Company documents"><Empty title="Company documents are for administrators." /></Page>;
  return (
    <Page title={r.copy.title ?? 'Company documents'} sub={r.copy.sub} loading={r.loading} error={r.error} reload={r.reload}>
      {banner ? <Note kind="bad">{banner}</Note> : null}
      <Section title="Add a document"><OpsForm name="saveCompanyDocument" label="Add document" fields={fieldsOf(kinds)} onDone={() => r.reload()} /></Section>
      {rows.length === 0 ? <Empty title={r.copy.empty ?? ''} /> : rows.map((d, i) => (
        <Section key={d.id} title={`${d.title} (${kind(d.kind)})`} i={i + 1} right={d.archived ? <Pill value="archived" /> : undefined}>
          <P>{d.version === 0 || !d.current ? 'No file yet.' : `Version ${d.version}, added ${stop(when(d.current.created_at))}`}{d.expires_on ? ` Ends ${d.expires_on}${d.days_left !== null && d.days_left <= 30 ? ` (${daysWords(d.days_left)})` : ''}.` : ''}{d.notes ? ` ${d.notes}` : ''}</P>
          {d.current ? <Download id={d.current.id} label="Download" /> : null}
          {!d.archived ? <Card><NewVersion id={d.id} onDone={() => r.reload()} /></Card> : null}
          {d.history.length > 1 ? <><P quiet>{`Earlier versions (${d.history.length - 1})`}</P>{d.history.slice(1).map((h) => <View key={h.id} style={{ gap: space.xs }}><P quiet>{`Version ${h.version}, ${when(h.created_at)}${h.note ? `: ${h.note}` : ''}`}</P><Download id={h.id} label={`Download version ${h.version}`} /></View>)}</> : null}
          <OpsForm name="saveCompanyDocument" label="Save details" kind="quiet" keep hidden={{ id: d.id, archived: String(d.archived) }} fields={fieldsOf(kinds, d)} onDone={() => r.reload()} />
          <OpsForm name="saveCompanyDocument" label={d.archived ? 'Bring back' : 'Archive'} kind="quiet" hidden={{ id: d.id, title: d.title, kind: d.kind, expires_on: d.expires_on ?? '', notes: d.notes ?? '', archived: String(!d.archived) }} onDone={() => r.reload()} />
        </Section>))}
    </Page>
  );
}
