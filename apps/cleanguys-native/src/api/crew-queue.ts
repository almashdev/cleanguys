// Offline writes for the crew screens: a status change or a clock in or out made without a signal is kept on the phone
// and sent when the signal is back. Pure TypeScript: the storage and the send call are passed in, so it runs under node --test.
export type Queued = { id: string; job: string; kind: 'status' | 'clock'; value: string; lat: number | null; lng: number | null; at: string };
export interface QueueStore { read(): Promise<string | null>; write(v: string | null): Promise<void> }
/** At most this many writes are kept: the secure store holds small values only. */
export const MAX_QUEUED = 10;

export async function pending(store: QueueStore): Promise<Queued[]> {
  try {
    const v = JSON.parse((await store.read()) ?? '[]') as unknown;
    return Array.isArray(v) ? (v as Queued[]).filter((x) => x && typeof x.job === 'string' && typeof x.value === 'string' && (x.kind === 'status' || x.kind === 'clock')) : [];
  } catch { return []; }
}
const save = (store: QueueStore, list: Queued[]) => store.write(list.length ? JSON.stringify(list) : null);

/** Keep one write. A newer status for the same job replaces an older one. Returns false when the queue is full. */
export async function enqueue(store: QueueStore, item: Omit<Queued, 'id' | 'at'>, now: Date = new Date()): Promise<boolean> {
  const list = (await pending(store)).filter((x) => !(x.kind === item.kind && x.job === item.job && item.kind === 'status'));
  if (list.length >= MAX_QUEUED) return false;
  list.push({ ...item, id: `${now.getTime()}-${list.length}`, at: now.toISOString() });
  await save(store, list);
  return true;
}

export type SendResult = { ok: true } | { ok: false; code: string; error: string };
/** Send the kept writes in order. A lost signal stops the run and keeps the rest; a refusal from the server is dropped
 *  and named in `refused`, so one bad write never blocks the others. */
export async function flush(store: QueueStore, send: (q: Queued) => Promise<SendResult>): Promise<{ sent: number; left: number; refused: string[] }> {
  const list = await pending(store);
  let sent = 0; const refused: string[] = []; const keep: Queued[] = [];
  for (let i = 0; i < list.length; i++) {
    const r = await send(list[i]!);
    if (r.ok) { sent++; continue; }
    if (r.code === 'offline' || r.code === 'rate') { keep.push(...list.slice(i)); break; }
    if (r.code === 'auth') { keep.push(...list.slice(i)); break; }
    refused.push(r.error);
  }
  await save(store, keep);
  return { sent, left: keep.length, refused };
}
