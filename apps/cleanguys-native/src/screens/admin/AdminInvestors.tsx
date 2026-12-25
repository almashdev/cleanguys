import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { Badge, Button, H2, Note, P, Row } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import { Page, Section } from '../staff/parts';
import { openDocument } from '../investor/open';
import type { AdminParams } from '../../api/admin';
import { AdminForm, admin, useAdminRead } from './parts';

// The site's /admin/investors (kit investor AdminInvestors): the documents library with every version (a replacement is
// a new version, every active investor is emailed once per version) and the people let into the investor portal.
// The words are the kit page's. A PDF is picked from the phone; a version opens in the phone's own viewer.
interface Item { id: string; title: string; archived: boolean; version: number; line: string; history: Array<{ id: string; line: string }> }
interface Data { kinds: Array<{ key: string; label: string; items: Item[] }>; investors: Array<{ id: string; name: string; email: string; status: string; seen: string }> }
const MAX = 20 * 1024 * 1024;

/** Pick a PDF under 20 MB from the phone; the form sends it as base64. */
function usePdf() {
  const [pdf, setPdf] = useState<{ name: string; b64: string } | null>(null); const [err, setErr] = useState<string | null>(null);
  async function pick() {
    setErr(null);
    const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    const a = r.canceled ? null : r.assets[0];
    if (!a) return;
    if ((a.size ?? 0) > MAX) { setErr('The PDF must be under 20 MB.'); return; }
    try { setPdf({ name: a.name, b64: await new File(a.uri).base64() }); } catch { setErr('That file could not be read. Try again.'); }
  }
  const field: ReactNode = <View style={{ gap: space.xs }}><Button kind="quiet" title={pdf ? `PDF: ${pdf.name}` : 'Choose a PDF (under 20 MB)'} onPress={pick} />{err ? <Note kind="bad">{err}</Note> : null}</View>;
  return { field, extra: (): AdminParams => (pdf ? { pdf: pdf.b64 } : {}), clear: () => setPdf(null) };
}
function Fold({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <View style={{ gap: space.s }}><Row title={title} trailing={open ? 'Close' : 'Open'} onPress={() => setOpen(!open)} />{open ? children : null}</View>;
}
function NewVersion({ item, reload }: { item: Item; reload: () => void }) {
  const f = usePdf(); const [busy, setBusy] = useState<string | null>(null); const [err, setErr] = useState<string | null>(null);
  async function openVersion(id: string) {
    setBusy(id); setErr(null);
    const r = await admin.version(id);
    setErr(r.ok ? await openDocument(r.data, item.title) : r.error); setBusy(null);
  }
  return (
    <View style={{ gap: space.s }}>
      {f.field}
      <AdminForm name="investorDocument" label={`Add version ${item.version + 1}`} hidden={{ item: item.id }} extra={f.extra} onDone={() => { f.clear(); reload(); }}
        fields={[{ k: 'link_url', label: 'Or a link to the deck (https)', type: 'url', placeholder: 'https://', max: 500 }, { k: 'note', label: 'What changed (optional)', max: 500 }]} />
      {err ? <Note kind="bad">{err}</Note> : null}
      {item.history.map((h) => <View key={h.id} style={{ gap: space.xs }}><P quiet>{h.line}</P><Button kind="quiet" title="Open" busy={busy === h.id} onPress={() => openVersion(h.id)} /></View>)}
    </View>
  );
}
function NewDocument({ kinds, reload }: { kinds: Data['kinds']; reload: () => void }) {
  const f = usePdf();
  return (
    <View style={{ gap: space.s }}>
      {f.field}
      <AdminForm name="investorDocument" label="Add the document" extra={f.extra} onDone={() => { f.clear(); reload(); }} fields={[
        { k: 'kind', label: 'Section', type: 'select', options: [...kinds.map((k) => [k.key, k.label] as const), ['_new', 'A new section'] as const] },
        { k: 'kind_label', label: 'New section name (only for a new section)', max: 60 },
        { k: 'title', label: 'Title', max: 120, need: 'the title' },
        { k: 'link_url', label: 'Or a link to the deck (https)', type: 'url', placeholder: 'https://', max: 500 }]} />
    </View>
  );
}

export function AdminInvestors() {
  const r = useAdminRead<Data>('investors'); const d = r.data;
  return (
    <Page title="Investors" {...r}>
      {d ? <>
        <Section title="Documents" i={0}>
          <P quiet>A replacement is a new version: every earlier one stays here. Every active investor is emailed once per version.</P>
          {d.kinds.map((k) => (
            <View key={k.key} style={{ gap: space.s, paddingBottom: space.m }}>
              <H2>{k.label}</H2>
              {k.items.length ? null : <P quiet>Nothing in this section yet.</P>}
              {k.items.map((i) => (
                <View key={i.id} style={{ gap: space.s, paddingBottom: space.m }}>
                  <P>{i.title}</P>{i.archived ? <Badge kind="warn">Hidden</Badge> : null}
                  <P quiet>{i.line}</P>
                  <AdminForm name="investorArchive" label={i.archived ? 'Show to investors' : 'Hide from investors'} kind="quiet" hidden={{ item: i.id, archived: i.archived ? 'false' : 'true' }} onDone={r.reload} />
                  <Fold title="Replace or see versions"><NewVersion item={i} reload={r.reload} /></Fold>
                </View>))}
            </View>))}
          <Fold title="Add a document"><NewDocument kinds={d.kinds} reload={r.reload} /></Fold>
        </Section>
        <Section title="People" i={1}>
          <P quiet>An investor signs in with a one-time link emailed to them. Pausing or ending an investor signs them out at once.</P>
          {d.investors.length === 0 ? <Empty title="No investor yet." /> : d.investors.map((v) => (
            <View key={v.id} style={{ gap: space.s, paddingBottom: space.m }}>
              <P>{v.name}</P><Badge>{v.status}</Badge><P quiet>{`${v.email}, ${v.seen}`}</P>
              {v.status === 'active' ? <AdminForm name="investorLink" label="Send sign-in link" kind="quiet" hidden={{ id: v.id, name: v.name }} onDone={r.reload} /> : null}
              <AdminForm name="investorSave" label={v.status === 'active' ? 'Pause' : 'Let in again'} kind="quiet" hidden={{ id: v.id, status: v.status === 'active' ? 'paused' : 'active' }} onDone={r.reload} />
            </View>))}
          <H2>Add an investor</H2>
          <AdminForm name="investorSave" label="Add and send the portal link" onDone={r.reload} fields={[
            { k: 'name', label: 'Name', max: 120, need: 'the name' }, { k: 'email', label: 'Email', max: 254, need: 'the email' }, { k: 'note', label: 'Note (optional, staff only)', max: 500 }]} />
        </Section>
      </> : null}
    </Page>
  );
}
