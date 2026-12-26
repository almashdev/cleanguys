import { createContext, useContext, useEffect, useRef } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { useSavedReload } from '@almash/kit/native-app/saved-files';

/** False on a tab that is kept ready behind the one on screen. */
export const TabShown = createContext(true);
/** Whether this screen is the one the person sees: its tab is open and no other screen covers it. */
export function useShown(): boolean { const tab = useContext(TabShown); return useIsFocused() && tab; }

/** Read again when the person comes back to this screen (from a job they just accepted, a quote they just signed, another
 *  tab), so nobody looks at an old answer. The first showing is the screen's own load. */
export function useReloadWhenShown(load: () => unknown) {
  const shown = useShown(); const was = useRef(shown); const f = useRef(load); f.current = load;
  useSavedReload(shown, load); // and when the signal is back
  useEffect(() => { if (shown && !was.current) f.current(); was.current = shown; }, [shown]);
}
