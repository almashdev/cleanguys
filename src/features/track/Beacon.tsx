'use client';
import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { takeWaitingTracks, type TrackDetail } from '@almash/kit/track/emit';
import { cookieChoice, visitorIds } from './ids';

// The first-party beacon: page views always (essential), the detailed signals only with analytics consent. It batches
// events and sends them to this site's own /api/t; a heartbeat keeps "on the site now" true while the tab is open.
type Ev = { k: string; path: string; d?: Record<string, string> };
const PRIVATE = /^\/(admin|staff|account|fleet|sign-in|sso|my-request|review|refer|unsubscribe)(\/|$)/;

export function Beacon() {
  const path = usePathname() ?? '/';
  useEffect(() => {
    if (PRIVATE.test(path)) return;
    const { vid, sid } = visitorIds();
    const queue: Ev[] = [];
    let timer: ReturnType<typeof setTimeout> | null = null;
    const send = (end = false) => {
      if (!queue.length && !end) return;
      const q = new URLSearchParams(location.search);
      const utm: Record<string, string> = {};
      for (const k of ['source', 'medium', 'campaign', 'term', 'content']) { const v = q.get(`utm_${k}`); if (v) utm[k] = v; }
      const body = JSON.stringify({ sid, vid, consent: cookieChoice() === 'analytics' ? 'analytics' : 'essential', ref: document.referrer ? new URL(document.referrer).host : undefined,
        landing: location.pathname, utm, ad: q.has('gclid') || q.has('fbclid') ? '1' : undefined, end: end ? '1' : undefined, events: queue.splice(0, 30) });
      if (end && navigator.sendBeacon) navigator.sendBeacon('/api/t', new Blob([body], { type: 'application/json' }));
      else void fetch('/api/t', { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(() => {});
    };
    const push = (e: Ev) => { queue.push(e); if (timer) clearTimeout(timer); timer = setTimeout(() => send(), 800); };
    const onTrack = (e: Event) => { const d = (e as CustomEvent<TrackDetail>).detail; if (d?.k) push({ k: d.k, path: location.pathname, d: d.d }); };
    push({ k: 'page_view', path });
    if (/^\/services\/[^/]+/.test(path)) push({ k: 'browse', path });
    for (const d of takeWaitingTracks()) push({ k: d.k, path, d: d.d });
    window.addEventListener('almash:track', onTrack);
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.('a');
      const href = a?.getAttribute('href') ?? '';
      if (/^(tel:|mailto:|https:\/\/wa\.me)/.test(href)) push({ k: 'contact_click', path: location.pathname, d: { via: href.startsWith('tel:') ? 'call' : href.startsWith('mailto:') ? 'email' : 'chat' } });
      else if (/(^|\/)quote(\b|$)|#quote/.test(href)) push({ k: 'cta_click', path: location.pathname });
    };
    document.addEventListener('click', onClick);
    const beat = setInterval(() => { if (document.visibilityState === 'visible') void fetch('/api/t', { method: 'POST', body: JSON.stringify({ beat: 1, sid, vid, path: location.pathname }), headers: { 'content-type': 'application/json' }, keepalive: true }).catch(() => {}); }, 60_000);
    const onHide = () => send(true);
    window.addEventListener('pagehide', onHide);
    return () => { window.removeEventListener('almash:track', onTrack); document.removeEventListener('click', onClick); window.removeEventListener('pagehide', onHide); clearInterval(beat); if (timer) { clearTimeout(timer); send(); } };
  }, [path]);
  return null;
}
