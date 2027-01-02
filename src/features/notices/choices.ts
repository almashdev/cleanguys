// What a client or a crew company chooses to get, by kind (0240). The kinds, their words and every rule are rows and
// functions in the database; here are the words around them and the reading of the form, one place for the site and the app.
export interface NoticeChoice { kind: string; label: string; about: string; /** null: not theirs to choose */ email: 'now' | 'day' | 'off' | null; day: boolean; text: boolean | null; push: boolean | null }
export interface NoticeCopy { title: string; intro: string; email: string; text: string; push: string; save: string; saved: string; textsOff: string; ways: Record<'now' | 'day' | 'off', string>; offers: Record<'now' | 'off', string>; always: string }

const SHARED = { title: 'What we send you', email: 'Email', text: 'Text message', push: 'Phone alert', save: 'Save my choices', saved: 'Saved. It counts from now on.', ways: { now: 'Each one as it happens', day: 'One email a day', off: 'No email' }, offers: { now: 'Send them', off: 'Do not send them' }, always: 'This email always comes.' };
export const CLIENT_NOTICE_COPY: NoticeCopy = { ...SHARED, intro: 'Choose what reaches you and how. Quotes, agreements, bookings, changes to your day, payments and sign-in always come by email.', textsOff: 'Text messages are off in Your details above. Turn them on there to choose by kind.' };
export const CREW_NOTICE_COPY: NoticeCopy = { ...SHARED, intro: 'Choose what reaches you and how. Payouts, your papers, your agreement, changes to your jobs and sign-in always come by email. Everything also stays in your portal.', textsOff: '' };

/** How one kind can come by email: offers are on or off, a daily email only where the kind allows it. */
export const waysOf = (c: NoticeChoice, copy: NoticeCopy): Array<['now' | 'day' | 'off', string]> =>
  c.kind === 'offers' ? [['now', copy.offers.now], ['off', copy.offers.off]] : [['now', copy.ways.now], ...(c.day ? [['day', copy.ways.day] as ['day', string]] : []), ['off', copy.ways.off]];

export interface NoticeSave { kind: string; email?: string; text?: boolean; push?: boolean }
const KIND = /^[a-z_]{2,30}$/;
/** The site's form: `kind` names each row and the channels it showed, because a switch that is off sends nothing. */
export const choicesFromForm = (f: FormData): NoticeSave[] => f.getAll('kind').map(String).slice(0, 20).flatMap((row) => {
  const [kind = '', shown = ''] = row.split(':');
  return KIND.test(kind) ? [{ kind, ...(shown.includes('e') ? { email: String(f.get(`email_${kind}`) ?? '').slice(0, 5) } : {}), ...(shown.includes('t') ? { text: f.get(`text_${kind}`) === 'on' } : {}), ...(shown.includes('p') ? { push: f.get(`push_${kind}`) === 'on' } : {}) }] : [];
});
/** The app's body: the same rows as JSON. */
export const choicesFromBody = (b: unknown): NoticeSave[] => {
  const list = (b as { choices?: unknown } | null)?.choices;
  return (Array.isArray(list) ? list : []).slice(0, 20).flatMap((x) => {
    const r = (x ?? {}) as Record<string, unknown>;
    return typeof r.kind === 'string' && KIND.test(r.kind) ? [{ kind: r.kind, ...(typeof r.email === 'string' ? { email: r.email.slice(0, 5) } : {}), ...(typeof r.text === 'boolean' ? { text: r.text } : {}), ...(typeof r.push === 'boolean' ? { push: r.push } : {}) }] : [];
  });
};
