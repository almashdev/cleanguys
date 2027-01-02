'use server';
import { revalidatePath } from 'next/cache';
import { cookies } from 'next/headers';
import { deskAction } from '@almash/kit/agents';
import { NOTICE, type AgentNotice } from '@/features/agents/notice';
import { door, showable } from '@/lib/db';
import { staff } from '@/server/session';

const DONE: Record<string, string> = { ask: 'Sent. The agent starts within a few minutes.', cancel: 'Cancelled.', retry: 'It runs again.', undo: 'Put back.', switch: 'Saved.', note: 'Saved.', answer: 'Sent to the agent. It tells them in its own words.', know_add: 'Added. Every agent has it now.' };

/** The Agents page's forms: ask, cancel, run again, switch on or off, extra instructions. The database checks the person and the role;
 *  its answer is shown once at the top of the page, in words. */
export async function agentDesk(fd: FormData): Promise<void> {
  const s = await staff(); const a = deskAction(fd);
  let n: AgentNotice;
  if (!s) n = { text: 'Your session has ended. Sign in again.', bad: true };
  else if (!a) n = { text: 'That action is not available.', bad: true };
  else if (s.grace && a.action === 'switch') n = { text: 'Admin changes wait until the sign-in service answers again.', bad: true };
  else try { await door(s, 'staff_do', 'agent_desk', a); n = { text: DONE[a.action] ?? 'Saved.' }; } catch (e) { n = { text: showable(e), bad: true }; }
  (await cookies()).set(NOTICE, JSON.stringify(n), { httpOnly: true, sameSite: 'strict', secure: process.env.INSECURE_COOKIES !== '1', path: '/', maxAge: 8 });
  revalidatePath('/staff/agents'); revalidatePath('/admin/agents');
}
