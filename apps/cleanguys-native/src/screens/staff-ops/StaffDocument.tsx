import { View } from 'react-native';
import { Card, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import type { SignCopy, SignOne } from '../../api/staff-ops';
import { Facts, Page, Section, when } from '../staff/parts';
import { OpsForm, useOps } from './parts';

// The site's /staff/documents/[id]: where one document stands, who opened and signed it, a reminder and the withdrawal.
export function StaffDocument({ params }: { params: Record<string, string> }) {
  const r = useOps<SignOne, SignCopy>('sign_doc', { id: params.id ?? '' }, 30); const d = r.data;
  const live = !!d && ['sent', 'opened', 'part', 'expired'].includes(d.state);
  return (
    <Page title={d?.title ?? 'Document to sign'} sub={d ? r.copy.lines?.[d.id]?.line : undefined} loading={r.loading} error={r.error} reload={r.reload}>
      {d ? <>
        <Card>
          <Facts rows={([['Number', d.number], ['Made by', d.by], ['Why withdrawn', d.withdrawn_why]] as Array<[string, string | null]>).filter(([, v]) => v)} />
          {d.state === 'draft' ? <P quiet>Mark the places and send it on the website.</P> : d.state === 'signed' ? <P quiet>The signed PDF is on this page of the website.</P> : null}
        </Card>
        <Section title="Who signs">
          {d.signers.map((s) => (
            <Card key={s.id}><View style={{ gap: space.s }}>
              <P>{s.name}</P>
              <P quiet>{`${s.email}. ${s.signed_at ? `Signed ${when(s.signed_at)}` : s.ended ? 'The link has ended' : s.opened_at ? `Opened ${when(s.opened_at)}` : d.sent_at ? 'Not opened yet' : 'Not sent yet'}`}</P>
              {live && s.can_remind ? <OpsForm name="remindSigner" label="Send a reminder" kind="quiet" hidden={{ id: d.id, signer: s.id }} onDone={r.reload} /> : null}
            </View></Card>))}
        </Section>
        {live ? <Section title="Withdraw it" i={1}>
          <P quiet>Its links stop working. A document that everyone signed stays.</P>
          <OpsForm name="withdrawDocument" label="Withdraw" kind="quiet" hidden={{ id: d.id }} fields={[{ k: 'note', label: d.any_signed ? 'Why (those who signed read it)' : 'Why (optional)', max: 300, ...(d.any_signed ? { need: 'why you withdraw it' } : {}) }]} onDone={r.reload} />
        </Section> : null}
      </> : null}
    </Page>
  );
}
