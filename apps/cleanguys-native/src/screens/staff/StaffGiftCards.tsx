import { useState } from 'react';
import { View } from 'react-native';
import { Button, Field, P } from '@almash/kit/native-app/ui';
import { space } from '@almash/kit/native-app/theme';
import { dollars, longDay } from '../../api/staff';
import type { ScreenProps } from '../../slice';
import { Flag } from '../../ui/flag';
import { ActForm, Lines, ListPage, Pill, Section, useMe, useRead, when } from './parts';

// The site's /staff/gift-cards: look a card up by code, number, name or email; give one free; record a payment by hand; send
// it again; void it. Finance and Admin act, Sales look up. The whole code is never shown to staff.
interface Gift { id: string; number: string; last4: string; source: 'sold' | 'free'; status: 'waiting' | 'active' | 'held' | 'void'; amount_cents: number; balance_cents: number; buyer: string | null; buyer_email: string | null; to_name: string | null; to_email: string; send_on: string | null;
  reason: string | null; void_reason: string | null; created_at: string; issued_by: string | null; moves: Array<{ kind: string; cents: number; after: number; reference: string | null; at: string }> }
interface Desk { on: boolean; min_cents: number; free_max_cents: number; owed_cents: number; sold_cents: number; used_cents: number; rows: Gift[] }
const MOVE: Record<string, string> = { issue: 'Put on the card', use: 'Used', return: 'Came back from a refund', void: 'Voided', refund: 'Given back to the buyer' };

function Row({ g, act, done }: { g: Gift; act: boolean; done: () => void }) {
  const [open, setOpen] = useState(false); const hidden = { id: g.id, number: g.number };
  return (
    <View style={{ gap: space.s }}>
      <P>{`${g.number} · ${dollars(g.balance_cents)} of ${dollars(g.amount_cents)} left`}</P>
      <View style={{ flexDirection: 'row' }}><Pill value={g.status} /></View>
      <P quiet>{`Code ends ${g.last4}. ${g.source === 'free' ? `Given free by ${g.issued_by ?? 'staff'}: ${g.reason ?? ''}` : `Bought by ${[g.buyer, g.buyer_email].filter(Boolean).join(', ')}`}`}</P>
      <P quiet>{`For ${g.to_name ? `${g.to_name}, ` : ''}${g.to_email} · ${g.send_on ? `emailed ${longDay(g.send_on)}` : when(g.created_at)}`}</P>
      {g.void_reason ? <P quiet>Voided: {g.void_reason}</P> : null}
      {g.moves.length ? <Button kind="quiet" title={open ? 'Hide the history' : `History (${g.moves.length})`} onPress={() => setOpen(!open)} /> : null}
      {open ? <Lines items={g.moves.map((m) => `${when(m.at)} · ${MOVE[m.kind] ?? m.kind} ${dollars(Math.abs(m.cents))}${m.reference && m.reference !== g.number ? ` on ${m.reference}` : ''} · ${dollars(m.after)} left`)} /> : null}
      {act && g.status === 'waiting' ? <ActForm name="giftPaidByHand" label="Record the payment" hidden={hidden} onDone={done} fields={[{ k: 'method', label: 'Paid by', type: 'select', options: [['etransfer', 'Interac e-Transfer'], ['cash', 'Cash'], ['cheque', 'Cheque']] }]} /> : null}
      {act && g.status === 'active' ? <ActForm name="sendGiftAgain" label="Send it again" kind="quiet" hidden={hidden} onDone={done} fields={[{ k: 'to_email', label: 'To another address (optional)', type: 'email', max: 200 }]} /> : null}
      {act && g.status !== 'void' ? <ActForm name="voidGift" label="Void the card" kind="quiet" hidden={hidden} onDone={done} fields={[{ k: 'reason', label: 'Why', max: 300, need: 'the reason' }]} /> : null}
      {act && g.status === 'void' && g.source === 'sold' && g.balance_cents > 0 ? <Flag title={`${dollars(g.balance_cents)} is still the buyer's`}>
        <P>A card payment goes back to their card. For an e-transfer, send the money first.</P>
        <ActForm name="giveBackGift" label="Give the money back" hidden={hidden} onDone={done} />
      </Flag> : null}
    </View>
  );
}

export function StaffGiftCards({ params }: Partial<ScreenProps>) {
  const role = useMe()?.role; const act = role === 'finance' || role === 'admin';
  const [typed, setTyped] = useState(params?.q ?? ''); const [q, setQ] = useState(params?.q ?? '');
  const r = useRead<Desk>('gift_cards', q ? { q } : {}); const d = r.data;
  return (
    <ListPage<Gift> title="Gift cards" sub={d ? `${d.on ? 'On sale on the website.' : 'Not on sale. An Admin turns them on in Settings, section Gift cards.'} Clients still hold ${dollars(d.owed_cents)}. Sold ${dollars(d.sold_cents)}, used ${dollars(d.used_cents)}.` : undefined}
      read={{ ...r, loading: r.loading && !d }} rows={d?.rows ?? []} keyOf={(x) => x.id} empty={q ? 'No gift card matches that.' : 'No gift card yet.'}
      top={d ? <View style={{ gap: space.m }}>
        <Field label="Code, number, name or email" value={typed} onChangeText={setTyped} maxLength={80} autoCapitalize="none" returnKeyType="search" enterKeyHint="search" onSubmitEditing={() => setQ(typed.trim())} />
        <Button title="Look up" onPress={() => setQ(typed.trim())} />
        {q ? <Button kind="quiet" title="Show all" onPress={() => { setTyped(''); setQ(''); }} /> : null}
        {act ? <Section title="Give a gift card">
          <P quiet>{`Free, up to ${dollars(d.free_max_cents)}.`}</P>
          <ActForm name="giveGift" label="Give a free card" kind="quiet" onDone={r.reload} fields={[
            { k: 'amount', label: 'Amount ($)', type: 'money', max: 12, need: 'the amount' }, { k: 'to_name', label: 'Their name', max: 120 }, { k: 'to_email', label: 'Their email', type: 'email', max: 200, need: 'their email' },
            { k: 'send_on', label: 'Email it on (empty: now)', type: 'date' }, { k: 'message', label: 'Message to them (optional)', type: 'area', max: 300 }, { k: 'reason', label: 'Why (staff only)', max: 300, need: 'why' }]} />
        </Section> : null}
      </View> : null}
      render={(g) => <Row key={g.id} g={g} act={act} done={r.reload} />} />
  );
}
