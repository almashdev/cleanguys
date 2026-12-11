import { useCallback, useEffect, useState } from 'react';
import { AppState } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { enqueue, flush, pending, type Queued, type QueueStore, type SendResult } from '../../api/crew-queue';
import { crewApi } from './parts';

// A status or clock write made without a signal waits here (in the Keychain or Keystore, like the sign-in) and is sent
// when the app comes back to the front, or every 20 seconds while something waits. The screens show how many wait.
const KEY = 'cleanguys.crew.queue';
const opts: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const store: QueueStore = { read: () => SecureStore.getItemAsync(KEY, opts), write: (v) => (v ? SecureStore.setItemAsync(KEY, v, opts) : SecureStore.deleteItemAsync(KEY, opts)) };
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());

const send = async (q: Queued): Promise<SendResult> => {
  const r = q.kind === 'status' ? await crewApi.status(q.job, q.value as 'en_route' | 'in_progress' | 'completed') : await crewApi.clock(q.job, q.value as 'in' | 'out', q.lat, q.lng);
  return r.ok ? { ok: true } : { ok: false, code: r.code, error: r.error };
};
export async function flushNow(): Promise<{ sent: number; left: number; refused: string[] }> { const r = await flush(store, send); changed(); return r; }

/** Send a status change or a clock write; with no signal it is kept and sent later. `kept` is true when it waits. */
export async function writeOrKeep(item: Omit<Queued, 'id' | 'at'>): Promise<{ ok: true; kept: boolean } | { ok: false; error: string }> {
  const r = await send({ ...item, id: '', at: '' });
  if (r.ok) return { ok: true, kept: false };
  if (r.code !== 'offline') return { ok: false, error: r.error };
  if (!(await enqueue(store, item))) return { ok: false, error: 'Too many changes are waiting for a signal. Wait until they are sent.' };
  changed();
  return { ok: true, kept: true };
}

/** How many writes wait for a signal, and a way to send them now. Retries when the app comes to the front and every 20 s. */
export function useWaiting() {
  const [n, setN] = useState(0);
  const refresh = useCallback(async () => setN((await pending(store)).length), []);
  useEffect(() => {
    Promise.resolve().then(refresh); listeners.add(refresh);
    const t = setInterval(() => { pending(store).then((l) => { if (l.length) flushNow(); }); }, 20000);
    const a = AppState.addEventListener('change', (s) => { if (s === 'active') flushNow(); });
    return () => { listeners.delete(refresh); clearInterval(t); a.remove(); };
  }, [refresh]);
  return { waiting: n, sendNow: flushNow };
}
