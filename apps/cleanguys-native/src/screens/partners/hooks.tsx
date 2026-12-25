import { useCallback, useEffect, useRef, useState } from 'react';
import { Button, Note } from '@almash/kit/native-app/ui';
import type { Answer } from '../../api';
import { useReloadWhenShown } from '../../shown';
import { useGo } from '../../nav';
import { meridiem } from '../../ui/month';

/** One read from the API with a reload: the data, the error words, the error kind, and whether it is loading. Keeps the last data on a failed reload. */
export function useLoad<T>(fn: () => Promise<Answer<T>>, deps: unknown[] = []) {
  const [data, setData] = useState<T | null>(null); const [err, setErr] = useState<string | null>(null); const [code, setCode] = useState<string | null>(null); const [loading, setLoading] = useState(true);
  const f = useRef(fn); f.current = fn;
  const reload = useCallback(async () => {
    setLoading(true); const r = await f.current(); setLoading(false);
    if (r.ok) { setData(r.data); setErr(null); setCode(null); } else { setErr(r.error); setCode(r.code); }
  }, []);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { Promise.resolve().then(reload); }, [reload, ...deps]);
  useReloadWhenShown(reload);
  return { data, setData, err, code, loading, reload };
}

/** The error of a read: the words, and a retry (offline or a failed call) or the way back in (the session ended). */
export function Problem({ err, code, retry }: { err: string | null; code: string | null; retry: () => void }) {
  const go = useGo();
  if (!err) return null;
  return (
    <>
      <Note kind={code === 'offline' ? 'warn' : 'bad'}>{code === 'auth' ? 'Your sign-in ended.' : err}</Note>
      {code === 'auth' ? <Button title="Sign in again" onPress={() => go('Account')} /> : <Button kind="quiet" title="Try again" onPress={retry} />}
    </>
  );
}

/** "Dec 3, 2026, 9:05 a.m." in Toronto time, the way the site writes it. */
export const when = (iso: string | null | undefined): string => (iso ? meridiem(new Date(iso).toLocaleString('en-CA', { timeZone: 'America/Toronto', dateStyle: 'medium', timeStyle: 'short' })) : '');
