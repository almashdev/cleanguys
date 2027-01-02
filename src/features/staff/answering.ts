// One person answers at a time (0250). While somebody types an answer the browser says so, at most once every HOLD_EVERY
// ms; the database keeps the hold and ends it by itself a few minutes after the last key. Pure (answering.test.ts).
export const HOLD_EVERY = 30_000;
export const LOOK_EVERY = 20_000;
export type AnswerDo = 'hold' | 'drop' | 'look';
export const answerLine = (name: string) => `${name} is answering this person now. You can read along. Write when they are done.`;
/** What typing does: take the hold, keep it, or let it go when the box is empty again. Null: nothing to send. */
export function answerStep(text: string, mine: boolean, last: number, now: number): Exclude<AnswerDo, 'look'> | null {
  if (!text.trim()) return mine ? 'drop' : null;
  return mine && now - last < HOLD_EVERY ? null : 'hold';
}
/** What a request may ask: a conversation and one of the three. Anything else is null. */
export function answerAsk(raw: unknown): { c: string; do: AnswerDo } | null {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return typeof o.c === 'string' && /^[a-z_]{2,20}:[\w.@+:-]{1,200}$/i.test(o.c) && (o.do === 'hold' || o.do === 'drop' || o.do === 'look') ? { c: o.c, do: o.do } : null;
}
