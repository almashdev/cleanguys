import { mergeFields, toBlocks, type Block } from '@almash/kit/esign';
import { isoDay } from '@almash/kit/time';
import { longDay } from '@/lib/money';

// The agreement texts (0261, 0262) as the website and the app show them. The filled-in preview is made by the same kit
// functions that make the page people sign, so what an Admin reads is what goes out.
export interface AgreementField { key: string; label: string; example: string }
export interface AgreementVersion { version: number; title: string; body: string; at: string; by: string | null; signed: number }
export interface AgreementOne { kind: string; name: string; about: string; fields: AgreementField[]; draft: { title: string; body: string; by: string | null; at: string; seen: string } | null; versions: AgreementVersion[] }
export interface SignAgain {
  on: boolean; pause: boolean; reminders: number[]; first_day: string; version: number;
  ask: { id: string; version: number; what: string; due_on: string; at: string; by: string | null; late: boolean } | null;
  companies: Array<{ id: string; name: string; status: string; version: number; signed_at: string }>;
}
export interface Agreements { list: Array<{ kind: string; name: string; about: string; version: number | null; published_at: string | null; draft: boolean }>; one: AgreementOne | null; again: SignAgain | null }

export const filled = (body: string, fields: AgreementField[]): Block[] => toBlocks(mergeFields(body, Object.fromEntries(fields.map((f) => [f.key, f.example]))));
export const AG = {
  title: 'Agreements', sub: 'The text people sign. Change it here, read it filled in, then publish it as a new version. Copies that are signed already never change.',
  texts: 'Choose an agreement', edit: 'Your text', editTitle: 'Title', editBody: 'Text', format: 'Start a line with # for the title, ## for a heading and - for a list. Leave an empty line between paragraphs.',
  fields: 'Fields the site fills in', save: 'Save and read it filled in', saved: 'Saved. Read it filled in, then publish it.', drop: 'Throw the draft away', dropped: 'The draft is gone. People sign the same text as before.',
  preview: 'Filled in, as people read it', previewHint: 'The names and amounts are examples.', read: 'I read the filled-in text and it is right', publish: 'Publish it', published: 'Published. Everyone who signs from now on signs this version.',
  versions: 'Versions', current: 'people sign this one', legal: 'The words are yours and are kept exactly as you write them. Have a lawyer read a change that matters.',
  draftBy: (d: NonNullable<AgreementOne['draft']>) => `Draft${d.by ? ` of ${d.by}` : ''}. Nobody signs it until you publish it.`,
  signed: (n: number) => `${n} signed cop${n === 1 ? 'y' : 'ies'}`
} as const;
export const AGAIN = {
  title: 'Ask companies to sign again', off: 'This is off. Turn on "Ask companies to sign a new agreement" in Settings, Subcontractors, to use it.',
  after: (a: SignAgain) => `Reminders go out ${a.reminders.join(' and ')} days before the date. After it, Dispatch get a To-do to call the company${a.pause ? ', and it gets no new offers until it signs' : '. Its offers go on'}. Change this in Settings.`,
  all: 'Every company signed the newest version.', waiting: (n: number) => `${n} compan${n === 1 ? 'y' : 'ies'} signed an older version.`, what: 'What changed (the companies read this)', due: 'Sign by', send: 'Ask them to sign', sent: 'Asked. Each company got an email and sees it in its portal.',
  asked: (a: NonNullable<SignAgain['ask']>) => `Asked to sign version ${a.version} by ${longDay(a.due_on)}${a.by ? `, by ${a.by}` : ''}${a.late ? '. The date has passed' : ''}.`, cancel: 'Stop asking', cancelled: 'Stopped. The agreements they signed stay in place.',
  company: (c: SignAgain['companies'][number]) => `${c.version ? `version ${c.version}` : 'an older version'}, signed ${longDay(isoDay(c.signed_at))}`,
  /** A company's own page. */
  home: 'A new agreement to sign', homeText: (x: { what: string; due: string; late: boolean }) => `${x.late ? 'The date to sign was' : 'Please read and sign it by'} ${longDay(x.due)}. What changed: ${x.what}`, homeStays: 'The agreement you signed stays in place until you sign the new one.', button: 'Read and sign the new agreement'
} as const;

/** The page for the phone app: the filled-in text and every line ready to show. */
export const agreementsForApp = (d: Agreements) => {
  const a = d.one, now = a?.versions[0], g = d.again;
  const old = g ? g.companies.filter((c) => c.version < g.version).length : 0;
  return {
    list: d.list, copy: { ...AG, draftBy: null, signed: null },
    one: a ? { ...a, line: `${a.about} ${a.draft ? AG.draftBy(a.draft) : now ? `It starts as version ${now.version}.` : ''}`.trim(), edit: { title: a.draft?.title ?? now?.title ?? '', body: a.draft?.body ?? now?.body ?? '' },
      preview: filled(a.draft?.body ?? now?.body ?? '', a.fields), versions: a.versions.map((v, i) => ({ ...v, line: `${AG.signed(v.signed)}${i === 0 ? `, ${AG.current}` : ''}` })) } : null,
    again: g ? { on: g.on, ask: g.ask ? { id: g.ask.id, line: AGAIN.asked(g.ask), what: g.ask.what } : null, can_ask: old > 0 && g.ask?.version !== g.version, line: old ? AGAIN.waiting(old) : g.companies.length ? AGAIN.all : '', after: AGAIN.after(g), first_day: g.first_day,
      companies: g.companies.map((c) => ({ id: c.id, name: c.name, line: AGAIN.company(c) })),
      copy: { title: AGAIN.title, off: AGAIN.off, what: AGAIN.what, due: AGAIN.due, send: AGAIN.send, cancel: AGAIN.cancel } } : null
  };
};
