import { expect, test } from 'vitest';
import { rulesAgent } from '@almash/kit/chat';
import { cleanguysChat, chatFaqs } from './brand';
import { HOME_FAQ, MORE_FAQ } from '@/lib/faq';

const brand = cleanguysChat({ facts: { phone: '(555) 555-0100', email: 'hello@example.test', hours: 'Monday to Saturday' }, lead: async () => ({ ok: false }) });
const says = async (text: string) => { const r = await rulesAgent(brand, { history: [], text }); return r.reply ?? r.handoff?.reason ?? ''; };

test('every question of the FAQ, word for word, reads its own answer in the chat', async () => {
  expect(chatFaqs()).toHaveLength(HOME_FAQ.length + MORE_FAQ.length);
  for (const q of [...HOME_FAQ, ...MORE_FAQ]) expect(chatFaqs().filter((f) => f.test.test(q.question.toLowerCase())).map((f) => f.topic), q.question).toEqual([q.question]);
});
test('a question the code does not understand gets no wrong answer (REQ-142: one shared word was enough before)', async () => {
  for (const q of ['Will I have to stay home while your people wash the windows?', 'Does your work leave marks on the glass?', 'Can I send my neighbour a request?']) expect(await says(q), q).toBe('no rule matched the question');
  expect(await says('What areas do you cover?')).toMatch(/Toronto and the Greater Toronto Area/);
  expect(await says('how do deposits work')).toMatch(/Only on larger jobs/);
});
