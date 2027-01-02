// Carries a calendar invite from the outbox row to the email that leaves. The kit joins emails that are due together and has no attachments on its
// rows, so the row's html holds a marker inside its content; the sender swaps every marker for the file.
import { CONTENT_START, type MailSender, type SesMail } from '@almash/kit/email';
import { eventIcs, type CalendarRow, type IcsSender } from '@/lib/ics';

export interface Invite { calendar: CalendarRow; by: IcsSender; to: string }
const MARK = /<!--ics:([0-9a-zA-Z-]+)-->/g;

/** The html with its marker. An html without the content mark keeps its words and gets no invite. */
export const markInvite = (html: string, id: string): string => html.replace(CONTENT_START, `${CONTENT_START}<!--ics:${id}-->`);

export function withInvites(sender: MailSender, invites: Map<string, Invite>): MailSender {
  return { send: (m: SesMail) => {
    const last = new Map<string, Invite>();
    for (const [, id] of m.html.matchAll(MARK)) {
      const i = invites.get(id!), had = i && last.get(i.calendar.uid);
      if (i && !(had && had.calendar.seq >= i.calendar.seq)) last.set(i.calendar.uid, i);   // two emails about one event in one: the last word counts
    }
    const files: NonNullable<SesMail['attachments']> = [];
    for (const i of last.values()) {
      try { files.push({ filename: i.calendar.method === 'CANCEL' ? 'cancelled.ics' : 'invite.ics', content: Buffer.from(eventIcs(i.calendar, i.by, i.to), 'utf8').toString('base64'), content_type: `text/calendar; method=${i.calendar.method}; charset=UTF-8` }); }
      catch (e) { console.error('calendar invite left out', i.calendar.uid, e instanceof Error ? e.message : ''); }   // the email goes all the same
    }
    const html = m.html.replace(MARK, '');
    return sender.send(files.length ? { ...m, html, attachments: [...(m.attachments ?? []), ...files] } : { ...m, html });
  } };
}
