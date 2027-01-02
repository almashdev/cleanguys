// Admin routes of the CleanGuys API (server: src/features/mobile/slices/admin.ts in the site). Pure TypeScript, so it
// runs under node --test: the caller passes `call` (api.call from session.ts). Reads and actions go by the site page's
// own names; the server allows only its list, checks the Admin, and the database checks the rule.
import type { Answer } from '@almash/kit/native-app/api-core';
import type { Done } from './staff';

type Call = <T>(who: 'staff', method: 'POST', path: string, body?: unknown) => Promise<Answer<T>>;
/** A form's values: text, a switch, or a PDF as base64. */
export type AdminParams = Record<string, string | boolean>;
/** A document to open: a PDF (signed for five minutes) or the deck's own link. */
export interface AdminOpen { kind: 'pdf' | 'link'; url: string }

export function createAdminApi(call: Call) {
  return {
    read: <T>(name: string, params: Record<string, string> = {}) => call<T>('staff', 'POST', '/admin/read', { name, params }),
    see: (kind: 'client' | 'crew', id: string) => call<Done & { look: { key: string; kind: string; name: string; ends_at: string } }>('staff', 'POST', '/admin/act', { name: 'seeAccount', params: { kind, id } }),
    act: (name: string, params: AdminParams) => call<Done>('staff', 'POST', '/admin/act', { name, params }),
    version: (id: string) => call<AdminOpen>('staff', 'POST', '/admin/investors/version', { id })
  };
}
export type AdminApi = ReturnType<typeof createAdminApi>;

/** Dollars as the older Admin pages write them: "$12.50". */
export const cad = (n: number | null | undefined) => `$${(n ?? 0).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** "in_progress" as the pages' words: "in progress". */
export const spaced = (s: string | null | undefined) => (s ?? '').replace(/_/g, ' ');
/** The site's short job reference: the number, or the first 8 characters of the id. */
export const jobRef = (j: { job_number?: string | null; id: string }) => j.job_number ?? j.id.slice(0, 8);
/** The amount a job shows: final, else quoted, else the "Not set" words. */
export const jobAmount = (j: { final_amount_cad?: number | null; quoted_amount_cad?: number | null }, notSet: string) =>
  j.final_amount_cad ? cad(j.final_amount_cad) : j.quoted_amount_cad ? cad(j.quoted_amount_cad) : notSet;
