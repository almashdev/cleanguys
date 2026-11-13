'use client';
import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';

// Lists and detail pages update without a reload: the screen asks for the versions of the topics it shows and
// refreshes when one changed. It pauses in a hidden tab.
export function Live({ topics, everyMs = 1500 }: { topics: string[]; everyMs?: number }) {
  const router = useRouter();
  const seen = useRef<string>('');
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      if (stop || document.visibilityState !== 'visible') return;
      try {
        const r = await fetch(`/api/live?topics=${topics.join(',')}`, { cache: 'no-store' });
        if (!r.ok) return;
        const v = JSON.stringify(await r.json());
        if (seen.current && seen.current !== v) router.refresh();
        seen.current = v;
      } catch { /* the next tick tries again */ }
    };
    void tick();
    const t = setInterval(tick, everyMs);
    return () => { stop = true; clearInterval(t); };
  }, [router, topics, everyMs]);
  return null;
}
