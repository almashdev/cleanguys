import { useCallback } from 'react';
import { useGo } from '../../nav';
import { matchLink } from '../../links';
import { allLinks, allScreens } from '../../slices';

/** Open a site path (a notice's link, the agreement's signing page) as the native screen that owns it. False when no screen does. */
export function useOpenPath() {
  const go = useGo();
  return useCallback((path: string): boolean => {
    const m = matchLink(path, allLinks);
    if (!m || !allScreens[m.screen]) return false;
    go(m.screen, m.params); return true;
  }, [go]);
}
