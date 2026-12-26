import { agentRoute } from '@almash/kit/agents';
import { askedIn, siteAnswer } from '@almash/kit/chat';
import { server } from '@/lib/db';
import { chatBrand } from '@/server/chat';
import { siteAi } from '@/server/site-ai';

// The role agents' one address (REQ-050): the runner on the server calls it with the agent's own key. The kit hashes the key and
// carries the step; app.agent_op decides everything and limits the calls of a key.
export const POST = agentRoute((key, op, args) => server('agent_op', { key, op, args }), {}, undefined,
  // before an agent starts: the site's own code, then its AI, answer a form, an email or a message when the facts hold the answer (REQ-142)
  async ({ record }) => { const text = askedIn(record); return text ? siteAnswer(await chatBrand(), siteAi(), { text }) : null; });
