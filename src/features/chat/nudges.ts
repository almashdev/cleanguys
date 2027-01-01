// What the live chat says first on a public page, up to four lines in a visit (platform REQ-145). Each line stands on its own and promises no
// price and no date: a person on our team writes the quote. Pages with nothing to ask about stay silent.
const QUIET = /^\/(careers|privacy|terms|cancellation-policy|become-a-subcontractor)(\/|$)/;
const ALL = ['Ask anything about a job here. Common questions get an answer right away.', 'Tell us the property and what needs doing, and we help you pick the right service.', 'Leave your email in the chat and the answer reaches you there too.'];
const LINES: [RegExp, string[]][] = [
  [/^\/commercial(\/|$)/, ['Tell us about your building or site, and how often it needs work. We take it from there.']],
  [/^\/(services|in|get|locations|versus)(\/|$)/, ['Describe what you see outside, and we tell you what the job involves.', 'Ask what a service includes, and how we prepare for it.']],
  [/^\/(faq|how-it-works|answers|guide|blog|notes)(\/|$)/, ['If your question is not on this page, write it here.']],
  [/^\/gift-cards(\/|$)/, ['Ask here how a gift card works and what it can be used for.']],
  [/^\/contact(\/|$)/, ['You can write to us here instead of the form.']],
  [/^\/$/, ['Tell us what needs cleaning outside, and we point you to the right service.']],
];
export const chatLines = (path: string): readonly string[] | null => (QUIET.test(path) ? null : [...(LINES.find(([re]) => re.test(path))?.[1] ?? []), ...ALL].slice(0, 4));
