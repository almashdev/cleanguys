import type { QuickAction } from '@almash/kit/native-app/glance';
// The app icon's long-press menu, for the first of the person's roles in this list. Every path is one of the app's links
// (glance.test.ts checks that).
const a = (id: string, title: string, symbol: string, path: string): QuickAction => ({ id, title, symbol, path });
const todos = a('todos', 'To dos', 'checklist', '/staff/todos');
export const QUICK: ReadonlyArray<readonly [string, readonly QuickAction[]]> = [
  ['crew', [a('today', 'Today', 'briefcase.fill', '/subcontractor'), a('jobs', 'My jobs', 'list.bullet', '/subcontractor/jobs'), a('calendar', 'My calendar', 'calendar', '/subcontractor/calendar'), a('earnings', 'Earnings', 'dollarsign.circle', '/subcontractor/earnings')]],
  ['admin', [a('requests', 'New requests', 'person.fill', '/staff/leads'), a('schedule', 'Schedule', 'calendar', '/staff/schedule'), a('payouts', 'Payouts', 'dollarsign.circle', '/staff/payouts'), todos]],
  ['dispatch', [a('schedule', 'Schedule', 'calendar', '/staff/schedule'), a('jobs', 'Jobs', 'briefcase.fill', '/staff/jobs'), a('checkins', 'Check-ins', 'checkmark.circle', '/staff/check-ins'), todos]],
  ['sales', [a('requests', 'New requests', 'person.fill', '/staff/leads'), a('quotes', 'Quotes', 'doc.text', '/staff/quotes'), a('messages', 'Messages', 'bubble.left.fill', '/staff/messages'), todos]],
  ['finance', [a('payments', 'Payments', 'creditcard', '/staff/payments'), a('payouts', 'Payouts', 'dollarsign.circle', '/staff/payouts'), a('accounting', 'Accounting', 'chart.bar', '/staff/accounting'), todos]],
  ['staff', [a('jobs', 'Jobs', 'briefcase.fill', '/staff/jobs'), a('messages', 'Messages', 'bubble.left.fill', '/staff/messages'), todos]],
  ['client', [a('book', 'Book a service', 'plus.circle', '/account/request'), a('visits', 'My jobs', 'calendar', '/account/history'), a('updates', 'Updates', 'bell', '/account/notifications')]],
  ['public', [a('quote', 'Get a quote', 'plus.circle', '/quote'), a('services', 'Services', 'sparkles', '/services'), a('contact', 'Contact us', 'phone', '/contact')]]
];
/** Whose day the widget and the card show, when a phone holds more than one sign-in. */
export const GLANCE_ROLES = ['crew', 'staff', 'client'] as const;
/** The calls that start, change or end a job's card. */
export const changesGlance = (method: string, path: string): boolean => method === 'POST' && /^\/crew\/(jobs\/[^/]+\/(status|clock)|offers\/[^/]+\/(reply|answer))$/.test(path);
