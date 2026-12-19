// Live chat instant reply (REQ-103; kit chat, CarmaCars REQ-1145). A damage or payment question reads a fixed answer at once,
// then a person replies. "Is CleanGuys insured?" stays an FAQ answer (src/lib/faq.ts), so it needs no hold line here.
// No line states a price, a promise or a contact.
import type { Escalation } from '@almash/kit/chat';

export const HOLD: Partial<Record<Escalation, string>> = {
  problem: 'If anyone is hurt, call 911 first. If we damaged something, tell us what happened here. A team member will reply shortly.',
  payment: 'We will check the payment on our side. A team member will reply here shortly.'
};
