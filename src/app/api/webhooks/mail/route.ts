import { takeMail } from '@almash/kit/mail-in';
import { server } from '@/lib/db';
import { mailDesks } from '@/lib/mail-desks';
import { facts } from '@/server/facts';

// An email to one of our desks (REQ-142). Cloudflare hands each one to our mail worker, which signs it with MAIL_IN_SECRET and sends it here;
// anything unsigned is refused, and without the secret the door is shut. A customer's email becomes a lead (app.inbox_mail_in), and an answer to an email of ours comes back to its conversation (0236), which code,
// the website's AI, an agent and then a person answer. The bank's "you received an e-Transfer" email is matched with what a client owes instead (REQ-150). A failure answers 500, so the worker sends it again.
export const dynamic = 'force-dynamic';
const CUSTOMER = /\b(quote|estimate|clean(ing|ed)?|wash(ing|ed)?|windows?|gutters?|driveway|deck|snow|my (house|home|building|job)|CG-J-?\d+)\b/i;
export async function POST(req: Request): Promise<Response> {
  const pay = (await facts()).etransfer_email;
  return takeMail(req, { secret: process.env.MAIL_IN_SECRET ?? '', ours: mailDesks(pay), payTo: [pay].filter(Boolean), customer: CUSTOMER, file: (p) => server('inbound_mail_take', p), receipt: (p) => server('bank_receipt_take', p) });
}
