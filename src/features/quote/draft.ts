// What was typed in the quote form, kept on this device only so a refresh loses nothing. It is cleared once the request
// is sent and is ignored after 7 days. Access notes (a gate code) are never kept.
const KEY = 'cg_quote_draft';
const DAYS = 7;
export const DRAFT_FIELDS = ['propertyType', 'storeys', 'property', 'yard', 'driveway', 'load', 'address', 'city', 'postal', 'preferredDate', 'message', 'name', 'phone', 'email'] as const;
/** `path` is the page it was typed on and `page` the values that page filled in by itself: they stay on that page. */
export interface Draft { at: number; step: number; services: string[]; fields: Record<string, string>; path: string; page: string[] }

export function readDraft(raw: string | null, now: number, path: string): Draft | null {
  try {
    const d = JSON.parse(raw ?? 'null') as Partial<Draft> | null;
    if (!d || typeof d.at !== 'number' || now - d.at > DAYS * 86_400_000 || !Array.isArray(d.services) || typeof d.fields !== 'object' || !d.fields) return null;
    const page = d.path !== path && Array.isArray(d.page) ? d.page : [];
    const fields = Object.fromEntries(DRAFT_FIELDS.flatMap((k) => (typeof d.fields![k] === 'string' && !page.includes(k) ? [[k, d.fields![k]!]] : [])));
    return { at: d.at, step: d.step === 1 || d.step === 2 ? d.step : 0, services: d.services.filter((s) => typeof s === 'string' && !page.includes(s)), fields, path: String(d.path ?? ''), page };
  } catch { return null; }
}
export const loadDraft = (): Draft | null => { try { return readDraft(localStorage.getItem(KEY), Date.now(), window.location.pathname); } catch { return null; } };
export const saveDraft = (d: Omit<Draft, 'at' | 'path'>): void => { try { localStorage.setItem(KEY, JSON.stringify({ ...d, at: Date.now(), path: window.location.pathname })); } catch { /* a full or closed store only loses the draft */ } };
export const clearDraft = (): void => { try { localStorage.removeItem(KEY); } catch { /* nothing was kept */ } };
