import { useCallback, useEffect, useState } from 'react';
import { Linking, ScrollView } from 'react-native';
import * as Location from 'expo-location';
import { money, words } from '../api';
import { api } from '../session';
import { Button, Card, H1, Note, P, Screen, Skeleton, success } from '@almash/kit/native-app/ui';

type J = { job_number: string; status: string; service: string; date: string | null; start: string | null; end: string | null; address?: { line1?: string; city?: string; postal?: string } | null; notes?: string | null; payout_cents?: number | null;
  checklist?: Array<{ label: string }>; can_start?: boolean };
const NEXT: Record<string, { to: 'en_route' | 'in_progress' | 'completed'; label: string }> = { assigned: { to: 'en_route', label: 'I am on my way' }, scheduled: { to: 'en_route', label: 'I am on my way' }, en_route: { to: 'in_progress', label: 'Start the job' }, in_progress: { to: 'completed', label: 'Finish the job' } };
/** One job for the crew: where, when, the checklist, and the next step. Before and after photos are added on the site (Subcontractor portal) in this version. */
export function CrewJob({ id, site }: { id: string; site: string }) {
  const [j, setJ] = useState<J | null>(null); const [err, setErr] = useState<string | null>(null); const [ok, setOk] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { const r = await api.crewJob(id); if (r.ok) { setJ(r.data as unknown as J); setErr(null); } else setErr(r.error); }, [id]);
  useEffect(() => { Promise.resolve().then(load); }, [load]);
  async function step(to: 'en_route' | 'in_progress' | 'completed') {
    setBusy(true); setErr(null); const r = await api.crewStatus(id, to); setBusy(false);
    if (r.ok) { success(); setOk('Saved.'); load(); } else setErr(r.error);
  }
  async function clock(action: 'in' | 'out') {
    setBusy(true); setErr(null);
    // the place is read once, at the press, and only if the person allowed it; without it the clock still records the time
    let lat: number | null = null, lng: number | null = null;
    try {
      const p = await Location.requestForegroundPermissionsAsync();
      if (p.granted) { const x = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }); lat = x.coords.latitude; lng = x.coords.longitude; }
    } catch { /* time only */ }
    const r = await api.crewClock(id, action, lat, lng); setBusy(false);
    if (r.ok) { success(); setOk(action === 'in' ? 'Clocked in.' : 'Clocked out.'); } else setErr(r.error);
  }
  const next = j ? NEXT[j.status] : undefined;
  return (
    <ScrollView>
      <Screen>
        {j === null && !err ? <Skeleton lines={3} /> : null}
        {j ? (
          <>
            <H1>{j.service}</H1>
            <Card>
              <P>{words(j.status)}. Job {j.job_number}{j.date ? `, ${j.date}` : ''}{j.start ? ` at ${j.start.slice(0, 5)}` : ''}</P>
              {j.address?.line1 ? <P quiet>{j.address.line1}{j.address.city ? `, ${j.address.city}` : ''}</P> : <P quiet>The address shows once you take the job.</P>}
              {j.payout_cents ? <P quiet>Pays {money(j.payout_cents)}</P> : null}
              {j.notes ? <P quiet>{j.notes}</P> : null}
              {j.address?.line1 ? <Button kind="quiet" title="Open in maps" onPress={() => Linking.openURL(`https://maps.google.com/?q=${encodeURIComponent(`${j.address?.line1 ?? ''} ${j.address?.city ?? ''}`)}`)} /> : null}
            </Card>
            {j.checklist?.length ? <Card><P>Checklist</P>{j.checklist.map((x, i) => <P key={i} quiet>{x.label}</P>)}</Card> : null}
            {next ? <Button title={next.label} onPress={() => step(next.to)} busy={busy} /> : null}
            {['en_route', 'in_progress'].includes(j.status) ? <><Button kind="quiet" title="Clock in" onPress={() => clock('in')} disabled={busy} /><Button kind="quiet" title="Clock out" onPress={() => clock('out')} disabled={busy} /></> : null}
            <Button kind="quiet" title="Add before and after photos on the site" onPress={() => Linking.openURL(`${site}/subcontractor/jobs/${id}`)} />
          </>
        ) : null}
        {err ? <Note kind="bad">{err}</Note> : null}
        {ok ? <Note kind="ok">{ok}</Note> : null}
      </Screen>
    </ScrollView>
  );
}
