'use client';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { publicClientEnv } from '@/lib/public-client';

// The bot check on a public form (Cloudflare Turnstile). The site key is read from the page at run time; without one
// nothing is drawn and the server takes the form only from our own page (src/server/human.ts). The answer lands in a
// hidden field named "turnstile" inside the form, which every form sends along.
interface Api { render: (el: HTMLElement, o: Record<string, unknown>) => string; remove: (id: string) => void }
const SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
const noSubscribe = () => () => undefined;
let loading: Promise<Api | null> | null = null;
function load(): Promise<Api | null> {
  const w = window as unknown as { turnstile?: Api };
  if (w.turnstile) return Promise.resolve(w.turnstile);
  loading ??= new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = SRC; s.async = true; s.defer = true;
    s.onload = () => resolve(w.turnstile ?? null);
    s.onerror = () => { loading = null; resolve(null); };
    document.head.appendChild(s);
  });
  return loading;
}

export function Turnstile({ action }: { action: string }) {
  const key = useSyncExternalStore(noSubscribe, () => publicClientEnv().turnstile, () => '');
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!key || !box.current) return;
    let id: string | null = null; let gone = false; let api: Api | null = null;
    void load().then((t) => {
      if (!t || gone || !box.current) return;
      api = t;
      id = t.render(box.current, { sitekey: key, action, size: 'flexible',
        callback: (token: string) => { if (field.current) field.current.value = token; },
        'expired-callback': () => { if (field.current) field.current.value = ''; } });
    });
    return () => { gone = true; if (api && id) { try { api.remove(id); } catch { /* already gone */ } } };
  }, [key, action]);
  return <><input ref={field} type="hidden" name="turnstile" defaultValue="" />{key ? <div ref={box} data-testid="bot-check" className="min-h-[65px]" /> : null}</>;
}
