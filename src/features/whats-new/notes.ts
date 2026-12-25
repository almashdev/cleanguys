import type { ReleaseNote } from '@almash/kit/whatsnew';

// What staff see once after a release (newest by date). Add a note when a release changes what staff do; the release name is unique.
export const STAFF_NOTES: ReleaseNote[] = [
  { release: 'p2026-12-25', date: '2026-12-25', summary: 'Visitors has a live map.',
    items: [
      'Admin and Sales: open Visitors to see who is on the site now on a street map, with the leads and jobs of the last 7 days.',
      'Tap a pin for the town, the page and how the person found us. The map updates by itself.'
    ] },
  { release: 'p2026-12-24', date: '2026-12-24', summary: 'Each staff role has an agent, and an Agents page to ask it.',
    items: [
      'Agents is in the menu: ask the agent of your role, and read what it did.',
      'An agent answers people who wait, prepares work and hands the rest to a person as a To do.',
      'An agent never moves money, never changes access, and each one starts switched off until an Admin turns it on.'
    ] },
  { release: 'p2026-12-19', date: '2026-12-19', summary: 'The chat answers a damage or payment question at once.',
    items: [
      'A chat question about damage or a payment gets a fixed answer at once, and a person still replies.',
      'A form that takes an email warns when it is an Apple Hide My Email address, which may not get our messages.'
    ] },
  { release: 'p2026-12-07', date: '2026-12-07', summary: 'The staff portal has a What\'s new note and a faster way to report a problem.',
    items: [
      'What\'s new is in the menu bar: open it any time to read the latest changes.',
      'Report a bug is next to it: describe what happened and a screenshot goes with the report.',
      'The prize game and the chat sit in their own corners and no longer cover each other.',
      'Payouts to subcontractor banks run through Airwallex once an Admin approves them.'
    ] }
];
