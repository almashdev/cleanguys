// The answer to the last form on the Agents page, kept for a few seconds in a cookie only the server reads.
export const NOTICE = 'cg_agents_notice';
export interface AgentNotice { text: string; bad?: boolean }
export function readNotice(raw: string | undefined): AgentNotice | null {
  try {
    const n = JSON.parse(raw ?? '') as Partial<AgentNotice> | null;
    return n && typeof n.text === 'string' && n.text ? { text: n.text.slice(0, 300), bad: n.bad === true } : null;
  } catch { return null; }
}
