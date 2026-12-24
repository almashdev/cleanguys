import { agentRoute } from '@almash/kit/agents';
import { server } from '@/lib/db';

// The role agents' one address (REQ-050): the runner on the server calls it with the agent's own key. The kit hashes the key and
// carries the step; app.agent_op decides everything and limits the calls of a key.
export const POST = agentRoute((key, op, args) => server('agent_op', { key, op, args }));
