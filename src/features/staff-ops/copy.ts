// The words of the staff pages that are not data (titles, the line under a title, empty and refusal lines). The site pages
// and the app screens read them from here, so a change is made once.
export const sla = (minutes: number) => `Everyone who waits for a person: new leads, live chats, reported problems and crew messages, oldest first. Past ${minutes} minutes it is late.`;
/** What waits on Unanswered, in words, and what its button says. */
export const WAITS: Record<string, { label: string; act: string }> = { lead: { label: 'New lead', act: 'Open' }, text: { label: 'Text', act: 'Reply' }, chat: { label: 'Live chat', act: 'Answer' }, problem: { label: 'Problem on a job', act: 'Answer' }, crew: { label: 'Crew message', act: 'Answer' } };
export const COPY = {
  unanswered: { title: 'Unanswered', empty: 'Everyone has an answer.', line: 'Texts and calls of our phone line are answered in the hub.' },
  messages: { title: 'Messages', sub: 'Every customer text in one place, newest first.', empty: 'No texts yet. They appear here when a customer writes to the line.', pick: 'Pick a conversation to read it.', optedOut: 'This number opted out of marketing texts.' },
  workChats: { title: 'Work chats', sub: 'Day to day questions run in our WhatsApp groups. Join each group below and set your member tag in it, so everyone sees your name and role.',
    tagHelp: 'In each group: tap the group name, then your own name, then Member tag, and paste this.', noLinkAdmin: "Paste this group's invite link in Settings, section staff.", noLinkStaff: 'The invite link is not set yet. An Admin was asked to add it.' },
  chat: { title: 'Live chat', sub: 'Visitors who write on the site. Take over when the assistant hands a chat to you.' },
  todos: { title: 'To do', sub: 'Follow-ups open by themselves when a request arrives and close by themselves when it is handled.', empty: 'All clear. The next request opens a To-do here.' },
  dataChecks: { title: 'Data checks', sub: 'Records with something that looks wrong: an address outside Ontario, insurance or WSIB missing, no payouts account, a phone number that is not valid. The same checks pop up on the company and job pages.',
    subsEmpty: 'Every company record looks right.', clientsEmpty: 'Every client record looks right.' },
  search: { title: 'Search', sub: 'Find a lead, client, quote, job or crew company by name, email, phone or number.', short: 'Type at least two letters.' },
  games: { title: 'Prize games', sub: "Codes won in the site's games, newest first. Each claim is also a lead with a To-do to call.", empty: 'No codes claimed yet.',
    prizes: "The chance of a prize is its weight out of the total of the prizes on ({total}). Another go never gives a code: it starts a second game. Timing and the games on are in Settings." },
  live: { title: 'Live', sub: 'What is happening right now. It updates by itself.' },
  alerts: { title: 'Alerts', sub: 'New requests, waiting leads and hot visitors.', empty: 'No alerts yet. You are told here the moment a request arrives.',
    prefs: 'Every notice shows here in the portal. Choose which ones also come by email. Notices about money, security and access always come.' },
  visitors: { title: 'Visitors', sub: 'Who is on the site and how ready they look. No third-party tracker is involved.' },
  seo: { title: 'SEO', sub: 'What Google shows of the site, read once a day, and the pages worth writing again.',
    notConnected: 'Not connected. Once connected, the site reads clicks, searches and index coverage once a day and sends the sitemap.', errorHelp: 'Google no longer accepts the connection. Connect again.',
    needsAdmin: 'An Admin connects Google.', needsKeys: 'Owner step: add the Google client id and secret to the server. The Connect button appears here after that.', needsVault: 'The database vault is not available here, so the token cannot be stored. It is available on the Almash server.',
    coverageEmpty: 'No page inspected yet. A few pages are inspected each day once Google is connected.', noFigures: 'No figures yet.', rewriteEmpty: 'None right now. A page lands here when it ranks at position 8 to 20, or is shown often and rarely clicked.' },
  documents: { title: 'Documents to sign', sub: 'Send any PDF to be signed: a site waiver, a form, a contract with a building. A quote is signed on its own page, and a subcontractor agreement in the crew portal, not here.', empty: 'No documents yet.',
    app: 'Upload a PDF and mark its places on the website. Here you follow it until everyone has signed.' },
  supplierPrices: { title: 'Supplier prices', sub: 'What each company asks for the same job, and prices of supplies, side by side.', empty: 'Nothing to compare yet.', noQuote: 'No quote yet.',
    app: 'Compare the prices here. Add and confirm a price on the website.' },
  companyDocuments: { title: 'Company documents', sub: 'Articles, insurance, WSIB, licences, the lease and agreements. Add a new version instead of replacing a file: the old ones stay in the history.', empty: 'No company documents yet.' },
  agents: { title: 'Agents', sub: 'One agent for each staff role. It answers people who wait, prepares work and hands the rest to a person. It never moves money.',
    off: 'No agent is switched on.', ask: 'Ask an agent', asked: 'What was asked and done', empty: 'Nothing yet.' },
  bugReports: { title: 'Bug reports', subAdmin: 'Everything staff sent with Report a bug, newest first. New ones are in the Almash hub inbox too.', subStaff: 'The bugs you reported, newest first, and where each one stands.', empty: 'No bug reports yet.' },
  noAccess: { title: 'This page is for Admins' }
} as const;
export const KINDS: ReadonlyArray<readonly [string, string]> = [['articles', 'Articles of incorporation'], ['insurance', 'Insurance'], ['wsib', 'WSIB'], ['licence', 'Licence or permit'], ['agreement', 'Agreement'], ['lease', 'Lease'], ['tax', 'Tax'], ['other', 'Other']];
/** "5 min", "2 h 5 min", "3 days": how long something has waited. */
export const wait = (m: number) => (m < 60 ? `${m} min` : m < 1440 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${Math.floor(m / 1440)} days`);
export const BUCKET: Record<string, string> = { indexed: 'Indexed', crawled: 'Crawled, not indexed', discovered: 'Found, not crawled', unknown: 'Unknown to Google', other: 'Other' };
export const pct = (n: number | null) => (n === null ? '' : `${(n * 100).toFixed(1)}%`);
export const pos = (n: number | null) => (n === null ? '' : Number(n).toFixed(1));
