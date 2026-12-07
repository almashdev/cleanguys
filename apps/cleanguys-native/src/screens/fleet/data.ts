import { useEffect, useState } from 'react';
import { api } from '../../session';
import { fleetApi, type FleetCopy } from '../../api/fleet';
import type { Answer } from '../../api';

/** The fleet API on the app's one client. */
export const fleet = fleetApi(api.call);

// The portal's words and lists come from the server (the site pages read the same module), once per run of the app.
let cached: Promise<Answer<FleetCopy>> | null = null;
const load = () => { cached ??= fleet.copy().then((r) => { if (!r.ok) cached = null; return r; }); return cached; };
/** The portal's words, or null while they load or when there is no connection. */
export function useFleetCopy(): { copy: FleetCopy | null; err: string | null; retry: () => void } {
  const [copy, setCopy] = useState<FleetCopy | null>(null); const [err, setErr] = useState<string | null>(null); const [n, setN] = useState(0);
  useEffect(() => { let on = true; load().then((r) => { if (!on) return; if (r.ok) { setCopy(r.data); setErr(null); } else setErr(r.error); }); return () => { on = false; }; }, [n]);
  return { copy, err, retry: () => setN((x) => x + 1) };
}
