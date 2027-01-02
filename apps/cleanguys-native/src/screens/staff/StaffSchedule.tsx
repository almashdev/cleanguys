import { useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Note, P } from '@almash/kit/native-app/ui';
import { Empty } from '../../ui/rows';
import { space } from '@almash/kit/native-app/theme';
import { longDay, shift } from '../../api/staff';
import type { ScreenProps } from '../../slice';
import { useGo } from '../../nav';
import { WeatherSource } from '../../ui/flag';
import { ActForm, Go, Page, Pill, Section, useMe, useRead } from './parts';
import { CallsOnSchedule } from './StaffCalls';
import { shortDay, slot } from '../../ui/month';

// The site's /staff/schedule: the week board for Dispatch. Each company's days (hours, time off, jobs with any clash),
// the jobs still to schedule, and the repeat visits. Sales and Finance read it.
interface BoardJob { id: string; job_number: string; status: string; start: string | null; end: string | null; city: string | null; service: string; series: boolean; clash: string | null; weather: string | null }
interface Board {
  from: string; days: string[];
  crews: Array<{ id: string; name: string; teams: number; days: Array<{ day: string; window: { starts: string; ends: string } | null; off: string | null; off_set: boolean; jobs: BoardJob[] }> }>;
  to_schedule: Array<{ id: string; job_number: string; service: string; city: string | null; preferred_date: string | null }>;
  series: Array<{ id: string; number: string; service: string; city: string | null; every_weeks: number; next_on: string; until_on: string | null; status: string; company: string | null; client: string | null }>;
}
const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

export function StaffSchedule({ params }: Partial<ScreenProps>) {
  const go = useGo(); const me = useMe();
  const [from, setFrom] = useState(/^\d{4}-\d{2}-\d{2}$/.test(params?.from ?? '') ? params!.from! : '');
  const r = useRead<Board>('sched_board', from ? { from } : {}); const b = r.data;
  const dispatch = me?.role === 'admin' || me?.role === 'dispatch';
  return (
    <Page title="Schedule" sub="Each company's week: its hours, time off and jobs. A clash shows in red and alerts Dispatch at once. A day with weather the job cannot take is marked. Repeat visits are made ahead of time." {...r}>
      {b ? <>
        <P>{longDay(b.from)} to {longDay(shift(b.from, 6))}</P>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
          <Button kind="quiet" title="Week before" onPress={() => setFrom(shift(b.from, -7))} />
          <Button kind="quiet" title="Week after" onPress={() => setFrom(shift(b.from, 7))} />
          <Button kind="quiet" title="This week" onPress={() => setFrom('')} />
        </View>
        <Section title={`To schedule (${b.to_schedule.length})`} i={0}>
          {b.to_schedule.length === 0 ? <Empty title="Every booked job has a company and a date." /> : b.to_schedule.map((j) => <Go key={j.id} title={j.job_number} detail={[j.service, j.city, j.preferred_date ? `asks for ${shortDay(j.preferred_date)}` : null].filter(Boolean).join(' · ')} onPress={() => go('StaffJob', { id: j.id })} />)}
        </Section>
        {b.crews.length === 0 ? <Empty title="No active company yet." /> : b.crews.map((c, i) => (
          <Section key={c.id} title={`${c.name}${c.teams > 1 ? ` (${c.teams} teams)` : ''}`} i={i + 1}>
            {c.days.map((d) => (
              <Card key={d.day}>
                <P>{short(d.day)}</P>
                <P quiet>{d.off_set ? `Time off${d.off ? `: ${d.off}` : ''}` : d.window ? slot(d.window.starts, d.window.ends) : 'Day off'}</P>
                {d.jobs.map((j) => (
                  <View key={j.id}>
                    <Go title={`${slot(j.start, j.end) || 'Any time'} · ${j.job_number}${j.series ? ' (repeat)' : ''}`} detail={`${j.service}${j.city ? `, ${j.city}` : ''}`} onPress={() => go('StaffJob', { id: j.id })} />
                    {j.clash ? <Note kind="bad">Clash: {j.clash}</Note> : null}
                    {j.weather ? <Note kind="warn">{`Weather: ${j.weather}`}</Note> : null}
                  </View>))}
              </Card>))}
          </Section>))}
        {b.crews.some((c) => c.days.some((d) => d.jobs.some((j) => j.weather))) ? <WeatherSource /> : null}
        {me && me.role !== 'finance' ? <CallsOnSchedule from={b.from} admin={me.role === 'admin'} i={b.crews.length + 1} /> : null}
        <Section title={`Repeat visits (${b.series.length})`} i={b.crews.length + 1}>
          {b.series.length === 0 ? <Empty title="No job repeats yet. Open a job and use Repeat this job." /> : b.series.map((s) => (
            <View key={s.id} style={{ gap: space.s, paddingBottom: space.m }}>
              <P>{`${s.number} · ${s.client ?? 'Client'} · ${s.service}${s.city ? `, ${s.city}` : ''} · every ${s.every_weeks === 1 ? 'week' : `${s.every_weeks} weeks`} · next ${longDay(s.next_on)}${s.until_on ? ` · until ${longDay(s.until_on)}` : ''} · ${s.company ?? 'no usual company'}`}</P>
              <Pill value={s.status} />
              {dispatch ? <>
                {s.status === 'active' ? <ActForm name="setSeries" label="Pause" kind="quiet" hidden={{ id: s.id, status: 'paused' }} onDone={r.reload} /> : <ActForm name="setSeries" label="Resume" kind="quiet" hidden={{ id: s.id, status: 'active' }} onDone={r.reload} />}
                <ActForm name="setSeries" label="End the repeat" kind="quiet" hidden={{ id: s.id, status: 'ended' }} onDone={r.reload} />
              </> : null}
            </View>))}
        </Section>
      </> : null}
    </Page>
  );
}
