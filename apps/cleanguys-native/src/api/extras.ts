// The site-wide widgets' API (server: src/features/mobile/slices/public.ts): live chat, the cookie choice, the referral
// prefill of the subcontractor application, and Guide me. Pure TypeScript (no React Native import), so it runs under node --test.
import type { Flow } from '@almash/kit/guide-me';
import type { Poll } from '@almash/kit/chat/visitor-state';
import type { Answer, Api } from '../api.ts';

// ---- Guide me ----------------------------------------------------------------------------------------------------------
export interface GuideState { on: boolean; run: { id: string; flow: string; portal: string; index: number; skipped: string[]; started_at: string } | null; flows: Flow[] }

export function extrasApi(call: Api['call']) {
  return {
    // opening a conversation is the checked route (the phone check); every later call carries its token
    chat: (body: Record<string, unknown>): Promise<Answer<Poll>> => call<Poll>('public', 'POST', body.action === 'open' ? '/chat/open' : '/chat', body),
    cookieChoice: (vid: string, choice: 'analytics' | 'essential') => call<{ ok: boolean }>('public', 'POST', '/public/cookie-choice', { vid, choice }),
    referral: (from: string) => call<{ contact: string | null; email: string | null; phone: string | null; service: string | null; area: string | null; company?: string | null } | null>('public', 'GET', `/public/referral/${encodeURIComponent(from)}`),
    guideState: (as: 'client' | 'staff') => call<GuideState>(as, 'GET', as === 'client' ? '/guide-me?as=client' : '/guide-me'),
    guideDo: (as: 'client' | 'staff', body: Record<string, unknown>) => call<{ ok?: boolean; id?: string }>(as, 'POST', as === 'client' ? '/guide-me?as=client' : '/guide-me', body)
  };
}

/** The application form's prefill and tracking from a deep link's params (?from=...&utm_source=...). */
export function applyTracking(params: Record<string, string> | undefined): { from: string; utm: Record<string, string> } {
  const p = params ?? {}; const utm: Record<string, string> = {};
  for (const k of ['utm_source', 'utm_medium', 'utm_campaign']) if (p[k]) utm[k] = p[k]!.slice(0, 80);
  return { from: /^[0-9a-f-]{36}$/.test(p.from ?? '') ? p.from! : '', utm };
}
