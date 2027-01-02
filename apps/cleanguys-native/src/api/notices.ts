// What we send you (server: src/features/notices/choices.ts): the same rows and words for a client, a crew and the fleet portal.
export interface NoticeChoice { kind: string; label: string; about: string; email: 'now' | 'day' | 'off' | null; day: boolean; text: boolean | null; push: boolean | null }
export interface NoticeCopy { title: string; intro: string; email: string; text: string; push: string; save: string; saved: string; textsOff: string; ways: Record<'now' | 'day' | 'off', string>; offers: Record<'now' | 'off', string>; always: string }
export interface NoticePage { choices: NoticeChoice[]; copy: NoticeCopy }
export type NoticeSave = Pick<NoticeChoice, 'kind' | 'email' | 'text' | 'push'>;
/** How one kind can come by email: offers are on or off, a daily email only where the kind allows it. */
export const waysOf = (c: NoticeChoice, copy: NoticeCopy): Array<[string, string]> =>
  c.kind === 'offers' ? [['now', copy.offers.now], ['off', copy.offers.off]] : [['now', copy.ways.now], ...(c.day ? [['day', copy.ways.day] as [string, string]] : []), ['off', copy.ways.off]];
/** What the Save sends: each kind with the channels it has. */
export const toSave = (list: NoticeChoice[]): NoticeSave[] => list.map(({ kind, email, text, push }) => ({ kind, email, text, push }));
