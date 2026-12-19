// The visitor's own random ids, kept in the browser: one for the browser (a year) and one for the visit (the tab).
// They are not tied to a name until the person sends a form.
const uuid = (): string => (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0]! & (15 >> (Number(c) / 4)))).toString(16)));
export function visitorIds(): { vid: string; sid: string } {
  let vid = '', sid = '';
  try {
    vid = localStorage.getItem('cg_vid') ?? '';
    if (!vid) { vid = uuid(); localStorage.setItem('cg_vid', vid); }
    sid = sessionStorage.getItem('cg_sid') ?? '';
    if (!sid) { sid = uuid(); sessionStorage.setItem('cg_sid', sid); }
  } catch { vid ||= uuid(); sid ||= uuid(); }
  return { vid, sid };
}
export type CookieChoice = 'analytics' | 'essential' | null;
export function cookieChoice(): CookieChoice {
  try { const c = localStorage.getItem('cg_cookies'); return c === 'analytics' || c === 'essential' ? c : null; } catch { return null; }
}
export function setCookieChoice(c: 'analytics' | 'essential') { try { localStorage.setItem('cg_cookies', c); } catch { /* private mode */ } window.dispatchEvent(new Event('cg:cookies')); window.dispatchEvent(new Event('almash:consent')); }
