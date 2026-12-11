'use client';
import '@almash/kit/ui/cookie-bar.css';
import { CookieBar } from '@almash/kit/ui/cookie-bar';
import { cookieChoice, setCookieChoice } from './ids';
import { COOKIE_COPY } from './cookie-copy';

// The cookie notice is the kit's one compact bar (REQ-096). The choice is kept in this browser and can be changed from
// the footer link at any time: analytics only on OK, essential cookies always.
export function CookieNotice() {
  return <CookieBar text={COOKIE_COPY.text}
    decided={() => cookieChoice() !== null} onChoice={(c) => setCookieChoice(c === 'all' ? 'analytics' : 'essential')}
    privacyHref="/privacy" reopenEvent="cg:cookie-settings" hideOn={/^\/(staff|admin)(\/|$)/} />;
}
export function CookieSettingsLink({ className }: { className?: string }) {
  return <button type="button" className={className} onClick={() => window.dispatchEvent(new Event('cg:cookie-settings'))}>Cookie settings</button>;
}
