import { expect, test } from 'vitest';
import { rulesAgent, handoffFor } from '@almash/kit/chat';
import { cleanguysChat } from './brand.ts';
import { HOLD } from './topics.ts';

const brand = cleanguysChat({ facts: { phone: '+1 555 0100', email: 'hello@example.test', hours: '8 to 6' }, lead: async () => ({ ok: false }) });
const hold = async (text: string) => handoffFor(await rulesAgent(brand, { history: [], text })).hold;

test('REQ-103: a damage or payment question gets a fixed answer at once, the insurance question stays an FAQ answer', async () => {
  expect(await hold('you damaged my fence today')).toMatch(/911/);
  expect(await hold('I was charged twice')).toMatch(/check the payment/);
  expect(await hold('can I speak to a manager')).toBeUndefined();
  const insured = await rulesAgent(brand, { history: [], text: 'Is CleanGuys insured?' });
  expect(insured.reply ?? '').toMatch(/insured/i);
  for (const l of Object.values(HOLD)) expect(l).not.toMatch(/\$\d|@|\d{3}[- ]\d{4}/);
});
