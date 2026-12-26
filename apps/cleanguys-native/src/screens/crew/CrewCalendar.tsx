import { useState } from 'react';
import { Card, Field, H2, P, Reveal, Row, Button } from '@almash/kit/native-app/ui';
import { DAY_NAMES, isClock, isDay, longDay, type Calendar } from '../../api/crew';
import { useGo } from '../../nav';
import { DateField, ScrollSheet } from '../../ui/fields';
import { space } from '@almash/kit/native-app/theme';
import { torontoToday, shortDay, slot } from '../../ui/month';
import { JobCard } from './JobCard';
import { Missing, PageList, Result, Tick, crewApi, useAct, useLoad, Waiting } from './parts';
import { Title } from '../../ui/title';

type Hours = Record<string, { on: boolean; start: string; end: string }>;
const fromCal = (c: Calendar): Hours => Object.fromEntries(DAY_NAMES.map((_, d) => { const h = c.hours[String(d)]; return [String(d), { on: !!h, start: h?.starts ?? '08:00', end: h?.ends ?? '18:00' }]; }));

/** Calendar (/subcontractor/calendar): the next two weeks, working hours and teams, time off. */
export function CrewCalendar() {
  const go = useGo();
  const { data: c, err, offline, reload } = useLoad(() => crewApi.calendar());
  const a = useAct();
  const [hours, setHours] = useState<Hours | null>(null); const [teams, setTeams] = useState<string | null>(null);
  const [from, setFrom] = useState(''); const [to, setTo] = useState(''); const [why, setWhy] = useState(''); const [adding, setAdding] = useState(false);
  if (!c) return <PageList items={[<Waiting key="w" err={err} offline={offline} retry={reload} />]} onRefresh={reload} />;
  const h = hours ?? fromCal(c); const t = teams ?? String(c.teams);
  const badTimes = DAY_NAMES.flatMap((n, d) => (h[String(d)]!.on && !(isClock(h[String(d)]!.start) && isClock(h[String(d)]!.end)) ? [`${n} times like 08:00`] : []));
  const offMissing = isDay(from) ? [] : ['the first day'];
  const set = (d: number, p: Partial<Hours[string]>) => setHours({ ...h, [String(d)]: { ...h[String(d)]!, ...p } });
  const items = [
    <Title key="t">{c.copy.title}</Title>, <P key="s" quiet>{c.copy.sub}</P>,
    <H2 key="nh">{c.copy.nextTitle}</H2>,
    ...c.days.map((d, i) => (
      <Reveal key={d.day} i={i}><Card><P>{longDay(d.day)}</P><P quiet>{d.off ? 'Time off' : d.window ? slot(d.window.starts, d.window.ends) : 'Day off'}</P>
        {d.jobs.map((j) => <JobCard key={j.id} j={j} open={(id) => go('CrewJob', { id })} />)}</Card></Reveal>)),
    <Card key="hours"><H2>{c.copy.hoursTitle}</H2><P quiet>{c.copy.hours}</P>
      {DAY_NAMES.map((n, d) => (
        <Card key={n}><Tick label={n} on={h[String(d)]!.on} onChange={(v) => set(d, { on: v })} />
          {h[String(d)]!.on ? <><Field label={`${n} from`} value={h[String(d)]!.start} onChangeText={(v) => set(d, { start: v })} placeholder="08:00" inputMode="numeric" maxLength={5} /><Field label={`${n} to`} value={h[String(d)]!.end} onChangeText={(v) => set(d, { end: v })} placeholder="18:00" inputMode="numeric" maxLength={5} /></> : null}</Card>))}
      <Field label="Teams working at once" value={t} onChangeText={setTeams} inputMode="numeric" maxLength={2} />
      <Missing list={badTimes} />
      <Button title="Save the hours" disabled={badTimes.length > 0 || !/^\d{1,2}$/.test(t)} busy={a.busy === 'hours'}
        onPress={() => a.run('hours', () => crewApi.saveHours({ hours: Object.fromEntries(DAY_NAMES.map((_, d) => [String(d), h[String(d)]!.on ? [h[String(d)]!.start, h[String(d)]!.end] as [string, string] : null])), teams: t }), async () => { setHours(null); setTeams(null); await reload(); })} />
    </Card>,
    <Card key="off"><H2>{c.copy.offTitle}</H2>
      {c.off.length ? c.off.map((o) => <Row key={o.id} title={`${shortDay(o.from)}${o.to !== o.from ? ` to ${shortDay(o.to)}` : ''}`} detail={o.reason ?? ''} trailing="Remove" onPress={() => a.run('rm', () => crewApi.removeTimeOff(o.id), reload)} />) : <P quiet>{c.copy.offEmpty}</P>}
      <Button kind="quiet" title="Add time off" onPress={() => setAdding(true)} />
      <P quiet>{c.copy.offNote}</P>
    </Card>,
    <Result key="r" ok={a.ok} bad={a.bad} />
  ];
  return (
    <>
      <PageList items={items} onRefresh={reload} actions={[{ id: 'off', label: 'Add time off' }]} onAction={() => setAdding(true)} />
      <ScrollSheet gap={space.m} open={adding} onClose={() => setAdding(false)} title="Add time off">
        <DateField label="First day" value={from} onChange={(v) => { setFrom(v); if (to && to < v) setTo(v); }} min={torontoToday()} />
        <DateField label="Last day" value={to} onChange={setTo} min={from || torontoToday()} optional empty="The same day" />
        <Field label="Why (optional)" value={why} onChangeText={setWhy} maxLength={200} />
        <Missing list={offMissing} />
        <Result ok={a.ok} bad={a.bad} />
        <Button title="Add time off" disabled={offMissing.length > 0} busy={a.busy === 'off'} onPress={async () => { if (await a.run('off', () => crewApi.addTimeOff(from, to || from, why), reload)) { setAdding(false); setFrom(''); setTo(''); setWhy(''); } }} />
      </ScrollSheet>
    </>
  );
}
