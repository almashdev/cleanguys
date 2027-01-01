import 'server-only';
import { codeThenAi, siteAnswer, staffAction, visitorAction, type ChatDb, type StaffDb } from '@almash/kit/chat';
import { server } from '@/lib/db';
import { cleanguysChat } from '@/features/chat/brand';
import { facts, phoneDisplay } from './facts';
import { rateKey } from './request';
import { siteAi } from './site-ai';

type J = Record<string, unknown>;
const call = (name: string, p: J) => server<J>(`kit_chat_${name}` as 'kit_chat_open', p);

// The database side of live chat: every call is one public.server name, with the arguments the SQL function takes.
const db: ChatDb = {
  open: (p) => call('open', { p }),
  poll: (token, after) => call('poll', { p_token: token, p_after: after }),
  typing: async (token) => Boolean(await call('typing', { p_token: token })),
  visitorMessage: (token, body) => call('visitor_message', { p_token: token, p_body: body }),
  aiReply: (token, p) => call('ai_reply', { p_token: token, p }),
  handoff: (token, reason, message) => call('handoff', { p_token: token, p_reason: reason, p_message: message ?? null }),
  contact: (token, p) => call('contact', { p_token: token, p }),
  staffNote: (token, note) => call('staff_note', { p_token: token, p_note: note }),
  taste: (token, p) => call('taste', { p_token: token, p })
};
const staffDb: StaffDb = {
  inbox: (by, p) => call('inbox', { p_by: by, p }),
  counts: (by) => call('counts', { p_by: by }),
  thread: (by, p) => call('thread', { p_by: by, p }),
  act: (by, action, p) => call('staff_do', { p_by: by, p_action: action, p }),
  // the visitor has left the page: the answer goes to the email they gave, once per ten minutes (REQ-035)
  away: (m) => call('reply_email', { to: m.email, name: m.name, message: m.body, once: m.once })
};

const GREETING = 'Hi, this is the CleanGuys assistant. Ask about our services or the area we cover, or leave your details for a free quote.';

type Lead = Parameters<typeof cleanguysChat>[0]['lead'];
/** What this business says about itself: the facts behind the chat and every other automatic answer. */
export async function chatBrand(lead: Lead = async () => ({ ok: false })) {
  const f = await facts();
  return cleanguysChat({ facts: { phone: phoneDisplay(f.support_phone), email: f.support_email, hours: f.hours_line }, lead });
}

/** One visitor request, answered in plain code (kit rulesAgent, REQ-086), then through the website's AI (REQ-142); what neither can answer goes to an agent or staff. */
export async function chatVisitor(body: J, headers: Headers): Promise<J> {
  const rk = await rateKey(headers);
  const brand = await chatBrand(async (p) => {
    try {
      await server('submit_contact', { name: p.name, email: p.email || null, phone: p.phone || null, message: `Live chat: ${p.message}${p.service ? ` (${p.service})` : ''}`, consent_marketing: false, form: 'contact', service: p.service, property_type: '', address: '', city: '', postal: '', preferred_date: '', path: '/chat', visitor: null, rate_key: rk });
      return { ok: true, reference: 'live chat' };
    } catch (e) { return { ok: false, message: e instanceof Error ? e.message : 'not saved' }; }
  });
  return visitorAction({
    db,
    greeting: () => GREETING,
    choices: () => ['What services do you have?', 'What areas do you cover?', 'I want a free quote'],
    answer: async (st, text) => codeThenAi(brand, siteAi(), { history: st.history, text, liked: st.liked, passed: st.passed, page: st.page, item: st.item, name: st.name, email: st.email, phone: st.phone }),
    known: (st, text) => siteAnswer(brand, siteAi(), { text, history: st.history, waits: true })   // while the chat waits for a person
  }, body);
}

/** A signed-in client opens the chat as themselves, so the desk sees who writes, whatever the page sent. */
export const fromClient = (b: J, me: { email: string; name: string | null } | null): J => (me && b.action === 'open' ? { ...b, name: me.name ?? undefined, email: me.email } : b);
/** Who a proven address is, for the chat. Their record does not answer: the address alone. */
export async function chatClient(email: string | null): Promise<{ email: string; name: string | null } | null> {
  if (!email) return null;
  const a = await server<{ customer: { name: string | null } | null }>('client_account', { email }).catch(() => null);
  return { email, name: a?.customer?.name ?? null };
}

export const chatStaff = (by: string, body: J) => staffAction(staffDb, by, body);
