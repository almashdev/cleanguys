import { useState } from 'react';
import { Linking, Text, View } from 'react-native';
import { Badge, Button, Card, Field, H2, P, Photo } from '@almash/kit/native-app/ui';
import { Screen } from '../../guide-scroll';
import { space, type, useTheme } from '@almash/kit/native-app/theme';
import { addressLine, dateTo, hhmm, isDay, jobStep, longDay, type JobView } from '../../api/client';
import { money } from '../../api';
import { useGo } from '../../nav';
import { DateField } from '../../ui/fields';
import { torontoToday, shortDay } from '../../ui/month';
import { JobMore } from './JobMore';
import { OwedCard } from './OwedCard';
import { Check, Choice, Facts, Loaded, Msg, Section, Stars, Steps, toneOf, cl, useAct, useLoad } from './parts';
import { phoneText } from '../../ui/phone';
import { Title } from '../../ui/title';

function Rate({ j, reload }: { j: JobView; reload: () => Promise<void> }) {
  const act = useAct(); const [stars, setStars] = useState(j.my_rating?.stars ?? 5); const [note, setNote] = useState(j.my_rating?.note ?? '');
  return (
    <Card>
      <H2>How did we do?</H2>
      <P quiet>{j.my_rating ? `You gave this job ${j.my_rating.stars} of 5. Thank you. You can change it below.` : 'Rate the work from 1 to 5. Dispatch read every rating.'}</P>
      <Stars value={stars} onChange={setStars} />
      <Field label="Anything to add (optional)" value={note} onChangeText={setNote} multiline maxLength={1000} />
      <Msg m={act.msg} />
      <Button kind="quiet" title={j.my_rating ? 'Change my rating' : 'Send my rating'} busy={act.busy} onPress={() => act.run(() => cl.jobRate(j.id, stars, note), reload)} />
      {j.my_rating && j.my_rating.stars >= 4 && j.review_url ? <Button kind="quiet" title="Share your review of CleanGuys on Google" onPress={() => Linking.openURL(j.review_url!)} /> : null}
    </Card>
  );
}
function Contact({ j, reload }: { j: JobView; reload: () => Promise<void> }) {
  const act = useAct(); const [open, setOpen] = useState(false); const [name, setName] = useState(j.alt_contact.name ?? ''); const [phone, setPhone] = useState(phoneText(j.alt_contact.phone ?? ''));
  return (
    <Card>
      <Button kind="quiet" title="Someone else lets the crew in" onPress={() => setOpen(!open)} />
      {open ? <>
        <P>The crew calls this person on the day if they need access. Clear both boxes to remove them.</P>
        <Field label="Name" value={name} onChangeText={setName} maxLength={120} /><Field label="Mobile phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <Msg m={act.msg} /><Button title="Save the contact" busy={act.busy} onPress={() => act.run(() => cl.jobContact(j.id, name, phone), reload)} /></> : null}
    </Card>
  );
}
/** A new date Dispatch asked for: yes or no. */
function Proposal({ j, d, reload }: { j: JobView; d: NonNullable<JobView['proposal']>; reload: () => Promise<void> }) {
  const act = useAct(); const [note, setNote] = useState('');
  return (
    <Card>
      <H2>{`Can we come on ${longDay(d.new_date)}?`}</H2>
      <P>{j.date ? `Your visit is booked for ${longDay(j.date)}. That day stays until you say yes.` : 'Nothing is set until you say yes.'}</P>
      {d.note ? <P quiet>{d.note}</P> : null}
      <Button title="Yes, that day works" busy={act.busy} onPress={() => act.run(() => cl.jobDate(j.id, { id: d.id, accept: true }), reload)} />
      <Field label="Which days suit you? (optional)" value={note} onChangeText={setNote} maxLength={500} />
      <Button kind="quiet" title="No, find another day" busy={act.busy} onPress={() => act.run(() => cl.jobDate(j.id, { id: d.id, accept: false, note }), reload)} />
      <Msg m={act.msg} />
    </Card>
  );
}
function Change({ j, reload }: { j: JobView; reload: () => Promise<void> }) {
  const act = useAct(); const [open, setOpen] = useState<'' | 'date' | 'hours' | 'cancel'>(''); const [date, setDate] = useState(''); const [note, setNote] = useState(''); const [hours, setHours] = useState('1'); const [reason, setReason] = useState(''); const [ok, setOk] = useState(false);
  const [free, setFree] = useState<Array<{ label: string; set: { date: string; anyway?: '1' } }>>([]);
  const move = async (day: string, anyway = false) => {
    setFree([]);
    if (await act.run(() => cl.jobChange(j.id, { kind: 'reschedule', date: day, note, anyway }), reload)) return;
    const r = await cl.freeDays(j.id, day); if (r.ok) setFree(r.data);
  };
  const toggle = (k: typeof open) => { setOpen(open === k ? '' : k); act.say(''); };
  const cx = j.cancel;
  return (
    <View style={{ gap: space.m }}>
      <Card>
        <Button kind="quiet" title="Move the date (same price)" onPress={() => toggle('date')} />
        {open === 'date' ? <><DateField label="New date" value={date} onChange={setDate} min={torontoToday()} /><Field label="Note (optional)" value={note} onChangeText={setNote} maxLength={500} />
          <Msg m={act.msg} /><Button title="Ask for this date" busy={act.busy} onPress={() => isDay(date) ? move(date) : act.say('Choose the new day.')} />
          {free.length ? <P quiet>Ask for</P> : null}{free.map((f) => <Button key={f.label} kind="quiet" title={f.label} busy={act.busy} onPress={() => { setDate(f.set.date); move(f.set.date, f.set.anyway === '1'); }} />)}</> : null}
      </Card>
      <Card>
        <Button kind="quiet" title="Add hours to the job" onPress={() => toggle('hours')} />
        {open === 'hours' ? <><P>Each added hour is {money(j.added_hour_cents)} before HST. We confirm before anything is added.</P>
          <Choice label="Hours" value={hours} options={['1', '2', '3', '4', '6', '8'].map((h) => ({ value: h, label: h }))} onChange={setHours} /><Field label="What else should we do?" value={note} onChangeText={setNote} maxLength={500} />
          <Msg m={act.msg} /><Button title="Ask for more time" busy={act.busy} onPress={() => act.run(() => cl.jobChange(j.id, { kind: 'add_hours', hours, note }), reload)} /></> : null}
      </Card>
      <Card>
        <Button kind="quiet" title="Cancel the job" onPress={() => toggle('cancel')} />
        {open === 'cancel' ? <><P>{cx.fee_cents > 0 ? `Cancelling now keeps ${money(cx.fee_cents)} of your deposit (${cx.fee_pct}% of the total, as your agreement says)${cx.refund_cents > 0 ? ` and refunds ${money(cx.refund_cents)}` : ''}.` : cx.paid_cents > 0 ? `Cancelling now is free: your ${money(cx.paid_cents)} comes back to your card.` : 'Cancelling now is free.'}</P>
          <Field label="Reason (optional)" value={reason} onChangeText={setReason} maxLength={300} />
          <Check on={ok} onChange={setOk}>I want to cancel on these terms.</Check>
          <Msg m={act.msg} /><Button kind="quiet" title="Yes, cancel the job" busy={act.busy} onPress={() => ok ? act.run(() => cl.jobCancel(j.id, cx.fee_cents, reason), reload) : act.say('Tick the box to confirm the cancellation terms.')} /></> : null}
      </Card>
    </View>
  );
}

/** One of my jobs: progress, date, crew, the work and the money, rating, tip, photos, messages, changes, contact and cancel. */
export function ClientJob({ id }: { id: string }) {
  const go = useGo(); const s = useLoad(() => cl.job(id), [id]); const { c } = useTheme();
  return (
    <Loaded s={s}>{(j) => {
      const L = j.labels; const step = jobStep(j.status, L.steps); const addr = addressLine(j.address);
      return (
        <Screen>
          <View style={{ gap: space.s }}><Title>{j.service}</Title><Badge kind={toneOf(j.status)}>{L.job[j.status] ?? j.status}</Badge></View>
          {j.status !== 'cancelled' && step >= 0 ? <Steps steps={L.steps} at={step} names={L.job} /> : null}
          <Card>
            <Facts rows={[['Date', j.date ? `${longDay(j.date)}${j.start ? `, ${hhmm(j.start)}${j.end ? ` to ${hhmm(j.end)}` : ''}` : ''}` : j.preferred_date ? `You asked for ${longDay(j.preferred_date)}; we confirm by email` : 'Date to be confirmed'], ['Crew', j.crew ?? 'Being assigned'], ['Address', addr || 'On file'], ['Job number', j.job_number]]} />
            {j.cancel_reason ? <P>Cancelled: {j.cancel_reason}</P> : null}
            {addr ? <Button kind="quiet" title="Open in maps" onPress={() => Linking.openURL(`https://maps.google.com/?q=${encodeURIComponent(addr)}`)} /> : null}
            {j.ics_url ? <Button kind="quiet" title="Add the job to your calendar" onPress={() => Linking.openURL(j.ics_url!)} /> : null}
          </Card>
          {j.proposal ? <Proposal j={j} d={j.proposal} reload={s.load} /> : null}
          {j.owed.length ? <Section title={j.owed.length > 1 ? `Still to pay: ${money(j.owed.reduce((n, r) => n + r.cents, 0))}` : 'Still to pay'}>{j.owed.map((r) => <OwedCard key={r.key} r={r} />)}</Section> : null}
          <Card>
            <H2>The work and the money</H2>
            {j.lines.map((l, i) => <Facts key={i} rows={[[l.label, money(l.total_cents)]]} />)}
            {j.money.charges.map((x, i) => <Facts key={`c${i}`} rows={[[`${x.label} (with HST)`, money(x.amount_cents + x.tax_cents)]]} />)}
            <Facts rows={[['Total with HST', money(j.money.total_cents)], ['Paid', money(j.money.paid_cents)], ...(j.money.balance_cents === null ? [] : [['Left to pay', money(Math.max(j.money.balance_cents, 0))] as [string, string]])]} />
            {j.refunds.map((r, i) => <P key={`r${i}`}>{r.done ? `${money(r.cents)} went back to you on ${dateTo(r.at)}.` : `${money(r.cents)} is coming back to you. We email you when it is on its way.`}</P>)}
            {j.money.invoices.length ? j.money.invoices.map((i) => <Button key={i.number} kind="quiet" title={`Invoice ${i.number}, ${money(i.amount_cents)}, ${L.invoice[i.status] ?? i.status}`} onPress={() => go('ClientInvoice', { token: i.token })} />) : <P quiet>Your invoice for the balance comes by email when the job is done.</P>}
          </Card>
          {j.more ? <JobMore m={j.more} reload={s.load} /> : null}
          {j.can_rate ? <Rate j={j} reload={s.load} /> : null}
          {j.tip_token ? <Card><H2>Thank your crew</H2><P quiet>{j.tipped_cents > 0 ? `You tipped ${money(j.tipped_cents)}. Thank you.` : 'Happy with the work? A tip goes to the crew who did it and the person who booked it.'}</P><Button kind="quiet" title="Add a tip" onPress={() => go('ClientTip', { token: j.tip_token!, from: 'account' })} /></Card> : null}
          {j.photos.length ? <Section title="Before and after">{j.photos.map((p) => <Photo key={p.id} uri={p.url} alt={`${p.type === 'after' ? 'After' : 'Before'} the work`} />)}</Section> : null}
          {j.messages.length ? <Card><H2>Messages</H2>{j.messages.map((m) => <View key={m.id}><Text style={{ fontSize: type.small, color: c.text2 }}>{m.from === 'customer' ? 'You' : m.from === 'fleet' ? 'Your crew' : 'CleanGuys'}, {dateTo(m.at)}</Text><P>{m.body}</P></View>)}</Card> : null}
          {j.changes.length ? <Section title="Your change requests">{j.changes.map((x, i) => <P key={i}>{x.kind === 'reschedule' ? `New date ${shortDay(x.new_date)}` : `${x.hours} added hours`}, {x.status === 'waiting' ? 'waiting for our answer' : x.status}{x.answer ? `: ${x.answer}` : ''}</P>)}</Section> : null}
          {!['completed', 'invoiced', 'paid', 'cancelled'].includes(j.status) ? <Contact j={j} reload={s.load} /> : null}
          {j.can_change ? <Change j={j} reload={s.load} /> : null}
          {j.updates.length ? <Section title="Updates">{j.updates.map((u, i) => <Text key={i} style={{ fontSize: type.small, color: c.text }}><Text style={{ color: c.text2 }}>{dateTo(u.at)}</Text> {u.label}</Text>)}</Section> : null}
        </Screen>
      );
    }}</Loaded>
  );
}
