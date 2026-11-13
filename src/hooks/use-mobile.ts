import { useSyncExternalStore } from 'react'

const MOBILE_BREAKPOINT = 768
const query = `(max-width: ${MOBILE_BREAKPOINT - 1}px)`

/** True on a phone-width screen. Reads the media query as an external store, so it never sets state in an effect. */
export function useIsMobile() {
  return useSyncExternalStore(
    (onChange) => { const mql = window.matchMedia(query); mql.addEventListener('change', onChange); return () => mql.removeEventListener('change', onChange) },
    () => window.matchMedia(query).matches,
    () => false
  )
}
