import 'server-only';
import { localModel, runAgent, STEP_SCHEMA, staffAction, visitorAction, type ChatDb, type StaffDb } from '@almash/kit/chat';
import { env } from '@/lib/env';
import { server } from '@/lib/db';
import { cleanguysChat } from '@/features/chat/brand';
import { facts, phoneDisplay } from './facts';
import { rateKey } from './request';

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
  staffNote: (token, note) => call('staff_note', { p_token: token, p_note: note })
};
const staffDb: StaffDb = {
  inbox: (by, p) => call('inbox', { p_by: by, p }),
  counts: (by) => call('counts', { p_by: by }),
  thread: (by, p) => call('thread', { p_by: by, p }),
  act: (by, action, p) => call('staff_do', { p_by: by, p_action: action, p })
};

const GREETING = 'Hi, this is the CleanGuys assistant. Ask about our services or the area we cover, or leave your details for a free quote.';

/** One visitor request on the server's own model. A missing model address is a hand-over to staff, never an error page. */
export async function chatVisitor(body: J, headers: Headers): Promise<J> {
  const f = await facts();
  const rk = await rateKey(headers);
  const brand = cleanguysChat({
    facts: { phone: phoneDisplay(f.support_phone), email: f.support_email, hours: f.hours_line },
    lead: async (p) => {
      try {
        await server('submit_contact', { name: p.name, email: p.email || null, phone: p.phone || null, message: `Live chat: ${p.message}${p.service ? ` (${p.service})` : ''}`, consent_marketing: false, form: 'contact', service: p.service, property_type: '', address: '', city: '', postal: '', preferred_date: '', path: '/chat', visitor: null, rate_key: rk });
        return { ok: true, reference: 'live chat' };
      } catch (e) { return { ok: false, message: e instanceof Error ? e.message : 'not saved' }; }
    }
  });
  const base = env.llmUrl;
  return visitorAction({
    db,
    greeting: () => GREETING,
    answer: async (st, text) => {
      if (!base) throw new Error('no local model is set up');
      return runAgent(brand, localModel({ base, model: env.llmModel, schema: STEP_SCHEMA as unknown as Record<string, unknown> }), { history: st.history, text, page: st.page, item: st.item, name: st.name, email: st.email, phone: st.phone });
    }
  }, body);
}

export const chatStaff = (by: string, body: J) => staffAction(staffDb, by, body);
