// The site-wide widgets' API (server: src/features/mobile/slices/public.ts): live chat, the cookie choice, the referral
// prefill of the subcontractor application, and Guide me. Pure TypeScript (no React Native import), so it runs under node --test.
import type { Flow } from '@almash/kit/guide-me';
import type { ChatUi } from '@almash/kit/chat/use-chat-ui';
import type { Answer, Api } from '../api.ts';

// ---- live chat (the kit ChatWidget's words, states and merge rules) ----------------------------------------------------
export type Sender = 'visitor' | 'ai' | 'staff' | 'system';
export interface Msg { id: number; sender: Sender; body: string; staff?: string | null; ui?: ChatUi | null }
export interface Poll { ok: boolean; error?: string; number?: string; status?: string; staff_typing?: boolean; has_contact?: boolean; agent?: string | null; token?: string; messages?: Msg[]; choices?: string[]; greeting?: string | null; liked?: string[]; passed?: string[] }
export interface ChatState { token: string | null; msgs: Msg[]; status: string; agent: string | null; typing: boolean; hasContact: boolean; last: number; unread: number }
export const CHAT = {
  brand: 'CleanGuys', placeholder: 'Write a message', launch: 'Chat', close: 'Close', person: 'Talk to a person', send: 'Send', save: 'Save',
  contactLabel: 'Phone or email, in case we get cut off', waiting: 'A team member will join soon.', closed: 'This chat is closed. Write a message to start again.',
  unavailable: 'Chat is not available right now. Please try again in a moment.', notSent: 'Your message did not send. Please try again.', badContact: 'That did not look like a phone number or an email.'
} as const;
/** The chat window's header: the person's name once one has joined. */
export const chatTitle = (agent: string | null) => (agent ? `${agent} from ${CHAT.brand}` : CHAT.brand);
export const POLL_OPEN_MS = 4000;
export const POLL_CLOSED_MS = 15000;
export const emptyChat = (token: string | null = null): ChatState => ({ token, msgs: [], status: 'ai', agent: null, typing: false, hasContact: false, last: 0, unread: 0 });
const TOKEN = /^[0-9a-f]{64}$/;
export const validChatToken = (t: string | null | undefined): t is string => !!t && TOKEN.test(t);

/** Fold an answer of the server into the chat (the kit widget's `merge`): new messages only, the unread count while closed,
 *  and a conversation the server no longer knows is forgotten. */
export function mergeChat(s: ChatState, p: Poll, isOpen: boolean): ChatState {
  if (!p.ok) return p.error === 'not_found' ? emptyChat() : s;
  const base: ChatState = { ...s, status: p.status ?? s.status, agent: p.agent ?? null, typing: Boolean(p.staff_typing), hasContact: p.has_contact !== undefined ? p.has_contact : s.hasContact };
  const fresh = (p.messages ?? []).filter((m) => m.id > s.last);
  if (!fresh.length) return base;
  return { ...base, last: Math.max(...fresh.map((m) => m.id)), msgs: [...s.msgs.filter((m) => m.id > 0), ...fresh], unread: isOpen ? 0 : s.unread + fresh.filter((m) => m.sender !== 'visitor').length };
}
/** What the window shows: the system lines stay hidden. */
export const shownMessages = (msgs: Msg[]) => msgs.filter((m) => m.sender !== 'system');
/** The contact box is offered once there is a conversation of more than one message and no way to reach the person yet. */
export const askContact = (s: ChatState) => !s.hasContact && !!s.token && s.msgs.length > 1;
/** One phone number or email typed into the contact box, as the body the server reads. */
export const contactBody = (v: string) => (v.includes('@') ? { email: v } : { phone: v });

// ---- Guide me ----------------------------------------------------------------------------------------------------------
export interface GuideState { on: boolean; run: { id: string; flow: string; portal: string; index: number; skipped: string[]; started_at: string } | null; flows: Flow[] }

export function extrasApi(call: Api['call']) {
  return {
    // opening a conversation is the checked route (the phone check); every later call carries its token
    chat: (body: Record<string, unknown>): Promise<Answer<Poll>> => call<Poll>('public', 'POST', body.action === 'open' ? '/chat/open' : '/chat', body),
    cookieChoice: (vid: string, choice: 'analytics' | 'essential') => call<{ ok: boolean }>('public', 'POST', '/public/cookie-choice', { vid, choice }),
    referral: (from: string) => call<{ contact: string | null; email: string | null; phone: string | null; service: string | null; area: string | null } | null>('public', 'GET', `/public/referral/${encodeURIComponent(from)}`),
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
