import { Linking, View } from 'react-native';
import { Button, Card, Note, P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { covered } from '../../ui/phone';
import { PhoneNumber } from './PhoneNumber';
import { space } from '@almash/kit/native-app/theme';
import { dollars } from '../../api/staff';
import { staffTierLine, type RewardStatus } from '../../api/rewards';
import type { ScreenProps } from '../../slice';
import { useGo } from '../../nav';
import { RequestBits, type RequestInfo } from './RequestBits';
import { ActForm, Facts, Go, Page, Pill, Section, staff, useMe, useRead, when } from './parts';
import { CallCard, type CallsOf } from './StaffCalls';
import { useState } from 'react';
import { CALL_TAPS, nextLine } from '@almash/kit/leads';

// The site's /staff/leads/[id]: one lead. Take it, call it on the shared line, move its status, build the quote from
// its request, note it, merge a repeat, or send a contractor the subcontractor application.
interface Detail {
  meeting?: CallsOf;
  rewards: RewardStatus | null; text_follow?: string | null; hot?: string | null; follow_up_at?: string | null; quote_services?: Array<{ slug: string; name: string }> | null;
  id: string; created_at: string; status: string; form: string; name: string | null; email: string | null; phone: string | null; city: string | null; postal: string | null; service: string | null;
  source_detail: string | null; search_terms: string | null; landing: string | null; campaign: string | null; referred_by: string | null; merged_into: string | null;
  duplicate_of: { id: string; name: string | null; created_at: string; status: string } | null; repeats: Array<{ id: string; created_at: string; form: string }>;
  owner_id: string | null; owner_name: string | null; in_service_area: boolean | null; message: string | null; next_step: string | null;
  requests: Array<RequestInfo & { id: string; number: string; status: string; service: string; property_type: string; address: string | null; city: string | null; postal: string | null; in_service_area: boolean | null; preferred_date: string | null; notes: string | null; created_at: string; quote: { id: string; status: string; total_cents: number } | null }>;
  notes: Array<{ id: string; body: string; at: string; by: string | null }>;
  todos: Array<{ id: string; title: string; due_at: string | null; done_at: string | null }>;
  history: Array<{ from: string | null; to: string; at: string; by: string | null }>;
  visits: Array<{ at: string; kind: string; path: string }>;
  opens_at?: string | null; claim_until?: string | null; waves?: Array<{ name: string; wave: number; opens_at: string }> | null; answering?: string | null;
  call_left?: 'take' | 'call' | null; call_skipped?: { why: string; by: string | null; at: string } | null;
}
const NEXT: Record<string, string[]> = { new: ['contacted', 'qualified', 'quoted', 'lost', 'spam'], contacted: ['qualified', 'quoted', 'won', 'lost'], qualified: ['quoted', 'won', 'lost'], quoted: ['won', 'lost'], lost: ['contacted'], spam: ['new'], won: [] };

export function StaffLead({ params }: ScreenProps) {
  const go = useGo(); const me = useMe();
  const r = useRead<Detail | null>('lead', { id: params.id ?? '' }); const l = r.data;
  const [calling, setCalling] = useState(false); const [callErr, setCallErr] = useState<string | null>(null);
  if (!l) return <Page title="Lead" loading={r.loading} error={r.error ?? (r.loading ? null : me?.role === 'sales' ? 'This lead is with another salesperson, or it was removed. An Admin can give it to you.' : 'That lead was not found.')} reload={r.reload} />;
  const next = NEXT[l.status] ?? [], again = nextLine(l), open = ['new', 'contacted', 'qualified', 'quoted'].includes(l.status);
  const done = () => r.reload();
  async function call() {
    setCalling(true); setCallErr(null);
    const a = await staff.call('lead', l!.id); setCalling(false);
    if (a.ok) Linking.openURL(a.data.url); else setCallErr(a.error);
  }
  return (
    <Page title={l.name ?? 'No name given'} sub={`${l.form === 'quote' ? 'Quote request' : l.form === 'unfinished' ? 'Unfinished form' : 'Message'} received ${when(l.created_at)}`}>
      {open && l.form === 'unfinished' ? <P>They left their contact in a form and did not send it. Reach out once: say who you are, ask if something was unclear, and offer to finish it with them.</P> : null}
      {open && l.form === 'unfinished' && l.email && l.status !== 'quoted' && (me?.role === 'sales' || me?.role === 'admin') ? <ActForm name="sendFinishLink" label="Email the link to finish" kind="quiet" hidden={{ id: l.id }} onDone={done} /> : null}
      {l.duplicate_of && !l.merged_into ? (
        <Card>
          <Note kind="warn">This looks like a repeat of an earlier lead (same email or phone).</Note>
          <Go title={`${l.duplicate_of.name ?? 'an earlier lead'}, received ${when(l.duplicate_of.created_at)}`} onPress={() => go('StaffLead', { id: l.duplicate_of!.id })} />
          <ActForm name="mergeLead" label="Merge into the earlier lead" hidden={{ id: l.id }} onDone={(d) => go('StaffLead', { id: d.id ?? l.duplicate_of!.id })} />
        </Card>) : null}
      {l.repeats?.length ? <><P>This person wrote again:</P>{l.repeats.map((x, i) => <Go key={x.id} title={`repeat ${i + 1}, ${when(x.created_at)}`} onPress={() => go('StaffLead', { id: x.id })} />)}</> : null}
      <Section title="Next step" right={<Pill value={l.status} />} i={0}>
        {l.answering ? <Note kind="warn">{`${l.answering} is answering this person now.`}</Note> : null}
        {l.owner_id ? <P quiet>Owner: {l.owner_name}</P> : l.opens_at ? <P>{`It is with other people first. It is open to you ${when(l.opens_at)}.`}</P> : <ActForm name="claimLead" label="Take this lead" hidden={{ id: l.id }} onDone={done} />}
        {l.owner_id && l.claim_until ? <P>{`${l.owner_id === me?.id ? 'Yours' : 'Theirs'} until ${when(l.claim_until)}. A call, an email, a quote or a note keeps it.`}</P> : null}
        {l.owner_id && open && (l.owner_id === me?.id || me?.role === 'admin') ? <ActForm name="releaseLead" label="Give it back" kind="quiet" hidden={{ id: l.id }} onDone={done} /> : null}
        {l.waves?.length ? <P quiet>{`Turns: ${l.waves.map((w) => `${w.name} ${when(w.opens_at)}`).join(', ')}`}</P> : null}
        {l.call_left && !l.opens_at ? <Card><Note kind="warn">{`${l.call_left === 'take' ? 'Take this lead and call first.' : 'Call first.'} Save what came of the call. Then you can email them or send a quote.`}</Note>
          {l.call_left === 'call' ? <ActForm name="skipLeadCall" label="Write without a call" kind="quiet" hidden={{ id: l.id }} onDone={done} fields={[{ k: 'why', label: 'Why (only staff read it)', max: 300, need: 'the reason' }]} /> : null}</Card> : null}
        {l.call_skipped ? <P quiet>{`Written to without a call. ${l.call_skipped.by ?? 'Staff'}, ${when(l.call_skipped.at)}: ${l.call_skipped.why}`}</P> : null}
        {l.phone && !covered(l.phone) && l.owner_id ? <><Button title="Call on the shared line" busy={calling} onPress={call} />{callErr ? <Note kind="bad">{callErr}</Note> : null}</> : null}
        {l.text_follow ? <P quiet>{l.text_follow}</P> : null}
        {again ? <P>{`${again}.`}</P> : null}
        {l.phone && open && (me?.role === 'sales' || me?.role === 'admin') ? <><P quiet>How did the call go?</P>{CALL_TAPS.map((t) => <ActForm key={t.key} name="callResult" label={`${t.label}: ${t.next.charAt(0).toLowerCase()}${t.next.slice(1)}`} kind="quiet" hidden={{ id: l.id, tap: t.key }} onDone={done} />)}</> : null}
        {next.length ? <ActForm name="setLeadStatus" label="Save status" hidden={{ id: l.id }} onDone={done} fields={[
          { k: 'status', label: 'Move to', type: 'select', options: next.map((s) => [s, s] as const) }, { k: 'next_step', label: 'Next step (optional)', max: 200, init: l.next_step ?? '' }]} />
          : <P quiet>This lead is closed as {l.status}.</P>}
      </Section>
      {me?.role === 'sales' || me?.role === 'admin' ? <CallCard m={l.meeting} hidden={{ lead_id: l.id }} first={(l.name ?? '').split(' ')[0] ?? ''} done={done} i={1} /> : null}
      <Section title="Contact" i={1}>
        <Facts rows={[
          ['Phone', <PhoneNumber key="p" value={l.phone} kind="lead" id={l.id} />],
          ['Email', l.email ? <Button kind="quiet" title={l.email} onPress={() => go('StaffInbox', { id: `lead:${l.id}` })} /> : 'Not given'],
          ['City', [l.city, l.postal].filter(Boolean).join(', ') || 'Not given'],
          ['Service area', l.in_service_area === true ? 'Inside' : l.in_service_area === false ? 'Outside the service area' : 'Not known yet'], ...(l.rewards ? [['Rewards', staffTierLine(l.rewards)] as [string, string]] : [])]} />
        {!l.email && (me?.role === 'sales' || me?.role === 'admin') ? <ActForm name="addLeadEmail" label="Save email address" kind="quiet" hidden={{ id: l.id }} onDone={done} fields={[{ k: 'email', label: 'Their email address', type: 'email', max: 254, need: 'their email address' }]} /> : null}
        {l.message ? <Card><P>{l.message}</P></Card> : null}
        <Button kind="quiet" title="Open the conversation" onPress={() => go('StaffInbox', { id: `lead:${l.id}` })} />
      </Section>
      {l.quote_services && (me?.role === 'sales' || me?.role === 'admin') ? (
        <Section title="Make a quote" i={2}>
          {l.email ? <ActForm name="quoteLead" label="Build the quote" hidden={{ id: l.id }} onDone={(d) => { done(); if (d.id) go('StaffQuote', { id: d.id }); }} fields={[
            { k: 'service', label: 'Service', type: 'select', init: '', need: 'a service', options: [['', 'Choose a service'], ...l.quote_services.map((s) => [s.slug, s.name] as const)] },
            { k: 'property_type', label: 'Property', type: 'select', init: 'house', options: [['house', 'House'], ['townhouse', 'Townhouse'], ['condo', 'Condo'], ['commercial', 'Commercial'], ['other', 'Other']] }]} />
            : <P>The quote is sent by email. Save their email address above first.</P>}
          <P quiet>The quote opens as a draft. The client gets it when you send it.</P>
        </Section>) : null}
      {l.requests.map((q, i) => (
        <Section key={q.id} title={`Quote request ${q.number}`} right={<Pill value={q.status} />} i={i + 2}>
          <RequestBits r={q} />
          <Facts rows={[['Property', q.property_type], ['Address', [q.address, q.city, q.postal].filter(Boolean).join(', ') || 'Not given'], ['Preferred date', q.preferred_date ?? 'Not given']]} />
          {q.notes ? <Card><P>{q.notes}</P></Card> : null}
          {q.quote ? <Go title={`Quote: ${q.quote.status === 'pending' ? 'draft' : q.quote.status}${q.quote.total_cents ? `, ${dollars(q.quote.total_cents)}` : ''}`} onPress={() => go('StaffQuote', { id: q.quote!.id })} />
            : <ActForm name="draftQuote" label="Build the quote" hidden={{ request_id: q.id }} onDone={(d) => { done(); if (d.id) go('StaffQuote', { id: d.id }); }} />}
          {!q.quote && q.status === 'requested' && (me?.role === 'sales' || me?.role === 'admin') ? <ActForm name="declineRequest" label="Decline the request" kind="quiet" hidden={{ request_id: q.id }} onDone={done} fields={[
            { k: 'message', label: 'Reason (the client reads it)', type: 'area', max: 1000, need: 'the reason' }]} /> : null}
        </Section>))}
      <Section title="Notes" i={8}>
        <ActForm name="addLeadNote" label="Save note" hidden={{ id: l.id }} onDone={done} fields={[{ k: 'body', label: 'Add a note', type: 'area', max: 2000, need: 'the note' }]} />
        {l.notes.map((x) => <View key={x.id} style={{ gap: space.xs }}><P>{x.body}</P><P quiet>{`${x.by ?? 'Staff'} · ${when(x.at)}`}</P></View>)}
      </Section>
      <Section title="Where this lead came from" i={9}>
        <Facts rows={[['Source', l.source_detail ?? 'Not known'], ...(l.hot ? [['Why now', l.hot] as [string, string]] : []), ['Search words', l.search_terms ?? 'Not given by the search site'], ['Landing page', l.landing ?? 'Not known'], ...(l.campaign ? [['Listing or campaign', l.campaign] as [string, string]] : []), ...(l.referred_by ? [['Referred by', l.referred_by] as [string, string]] : [])]} />
        {!l.referred_by && !l.merged_into && (me?.role === 'sales' || me?.role === 'admin') ? <ActForm name="tagReferral" label="Add the referral" kind="quiet" hidden={{ id: l.id }} onDone={done} fields={[{ k: 'code', label: 'Referral code', max: 6, need: 'the code' }]} /> : null}
      </Section>
      {l.email && l.owner_id && ['new', 'contacted', 'qualified'].includes(l.status) ? (
        <Section title="A contractor, not a client?" i={10}>
          <P quiet>If this person runs a crew and wants work, send them the subcontractor application with their details already filled in. The lead closes as referred.</P>
          <ActForm name="referLeadAsSub" label="Send the application" kind="quiet" hidden={{ id: l.id }} onDone={done} />
        </Section>) : null}
      <Section title="To do" i={11}>{l.todos.length ? l.todos.map((t) => <P key={t.id}>{`${t.done_at ? 'Done: ' : ''}${t.title}${!t.done_at && t.due_at ? ` · due ${when(t.due_at)}` : ''}`}</P>) : <Empty title="No To-dos for this lead." />}</Section>
      <Section title="History" i={12}>{l.history.length ? l.history.map((h, i) => <P key={i}>{`${h.from ?? 'start'} to ${h.to} · ${h.by ?? 'system'} · ${when(h.at)}`}</P>) : <Empty title="No status change yet." />}</Section>
      <Section title="On the site" i={13}>{l.visits.length ? l.visits.slice(0, 15).map((v, i) => <P key={i}>{`${when(v.at)} ${v.kind.replace(/_/g, ' ')} ${v.path}`}</P>) : <Empty title="No visit is linked to this lead." />}</Section>
    </Page>
  );
}
