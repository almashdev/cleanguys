import type { ReleaseNote } from '@almash/kit/whatsnew';

// What staff see once after a release (newest by date). Add a note when a release changes what staff do; the release name is unique.
export const STAFF_NOTES: ReleaseNote[] = [
  { release: 'p2027-01-03-five-agents', date: '2027-01-02', summary: 'Five agents with a name, and one list of what we tell customers.',
    items: [
      'Felix helps visitors and leads, Gordon does Dispatch and the Admin desk, Victoria does Finance. The names are for us only.',
      'Olivia is new: she answers clients with a booked or finished job and looks at low ratings. Skye is new: she drafts posts and words for a page. A person approves everything Skye writes. Both are off until an Admin turns them on.',
      'Dispatch: Gordon answers crew companies, also when they write on the contact form.',
      'Admins: Agent switches has What we tell customers. Add an answer once and every agent uses it, and the website too when you tick the box.',
      'Admins: when an agent needs a decision, write it under Decide, and let the agent answer. It tells the client in its own words.',
      'After a phone call, the agent does the next steps you agreed, unless you write to the person within two hours.'
    ] },
  { release: 'p2027-01-02-address-first', date: '2027-01-02', summary: 'A visit is confirmed once we know the street address.',
    items: [
      'Dispatch: a job with no street address shows a box for it, and a To do asks for it. The client gets the booked email once it is saved.',
      'Sales: the To do about late follow-ups also comes when the agents are off.'
    ] },
  { release: 'p2027-01-02-crew-delete', date: '2027-01-02', summary: 'A crew company can delete its own account.',
    items: [
      'Dispatch: a company that deletes its account shows as Deleted company and gets no more offers. Open offers to it are withdrawn. It cannot delete while a job is booked or a payout is on its way.'
    ] },
  { release: 'p2027-01-03-finish', date: '2027-01-02', summary: 'Calls by appointment, invoices to anyone, company statements, and more you can put right yourself.',
    items: [
      'Sales: a lead says when it is open to you and until when it is yours. You see who is answering a person now, and Give it back frees a lead.',
      'Sales and Dispatch: once an Admin sets Call hours on Schedule, a lead or a company that is joining can book a call with you. Crew companies handed over by a finder are under Crew companies to call.',
      'Dispatch: book over a clash with a reason. Put a step of the day right, and nobody is told unless you tick it. A job still open in the evening gives you a To do.',
      'Finance: write an invoice to any person or company, bill repeat visits, approve the monthly statement of each crew company, book receipts and money owed back, and split a payment.',
      'Finance: phone numbers are covered. Press Show number or Call.',
      'Everybody: send a receipt on Expenses, or take its picture in the app. You get a digest in the evening and on Friday; turn each off on Alerts.',
      'Admin: see an account as the client or the company sees it, merge two accounts of one person, change the text of agreements, set what each company is paid, invite new companies, and see which old files would be deleted. What sends, charges or deletes by itself starts switched off in Settings.'
    ] },
  { release: 'p2027-01-02-inbox', date: '2027-01-02', summary: 'One inbox: every chat, text, email and form of a person in one conversation.',
    items: [
      'Inbox takes the place of Messages. Who waits longest comes first, and your answer goes out by chat, text or email from the same page.',
      'Sales and Dispatch: open a job or a lead and press Open the conversation. A job also lists every message and update of its client.',
      'Sales: emails that made no lead are under Set aside on Leads, each with the reason. Press This is a customer to make one a lead.',
      'Finance: read what a client with a job wrote to us. The others answer.',
      'Admin: a To do names the staff pages that were slow yesterday.',
      'The app has the same inbox.'
    ] },
  { release: 'p2027-01-02-hottest-leads', date: '2027-01-02', summary: 'Leads show who to call now first.',
    items: [
      'Sales: Leads starts with the hottest lead, and says why under the name: contact is due, just came in, asked for a price. Pick Newest first to see them by time.',
      'Live chat is for Sales, Dispatch and Admin. Finance no longer opens it.'
    ] },
  { release: 'p2027-01-02-app-evidence', date: '2027-01-02', summary: 'You can add evidence photos from the app.',
    items: [
      'Dispatch and Finance: on a job in the app, add up to 8 photos to a fee or a damage claim from your camera roll or camera. They send while you go on, and save by themselves when they arrive. This comes with the next app update.'
    ] },
  { release: 'p2027-01-01-gaps', date: '2027-01-01', summary: 'You see it when a job is paid twice, and when something is wrong during a job.',
    items: [
      'Finance: a To do says when more came in than a job costs. Refund it on the job, press I gave back, or Keep it as credit. It closes by itself.',
      'Dispatch: a client can report a problem while the crew is at work. Call the client within 15 minutes. The crew is told too.',
      'Sales and Dispatch: Unanswered also lists live chats and problems on jobs. Texts and calls are in the hub.',
      'A message to a client with somebody else\'s email address or phone number in it is not sent. The page says what to take out.',
      'A signed-in client shows by name in Live chat.'
    ] },
  { release: 'p2027-01-01-etransfers', date: '2027-01-01', summary: 'e-Transfers find the job they pay, and a payment written down wrong can be put right.',
    items: [
      'Finance: Payments starts with the e-Transfers from the bank. Each shows the job it most likely pays. Record it, or close it with a reason.',
      'Finance: record a deposit on a quote on Payments. The job is booked when the deposit is complete.',
      'Finance: a quote with part of its deposit in stays open and the client is asked for the rest. When such a quote is taken back or declined, a To do asks you to give the money back or move it.',
      'Finance: The e-Transfer did not work tells the client why and what is still to pay.',
      'Finance: Put it right under a payment moves it, changes it or takes it back. The crew\'s pay stays as it is, and a To do asks you to look at it.',
      'Admin: every e-Transfer waits for a person until an owner presses Record proven ones by itself on Payments.'
    ] },
  { release: 'p2027-01-01-emails-and-leads', date: '2027-01-01', summary: 'Clients and crews hear from us at every step, and you can ask for another day.',
    items: [
      'Dispatch: open Ask the client for another day on a job. They answer yes or no from the email, and the job moves when they say yes.',
      'Sales: Decline the request sends your reason to the client. Email the link to finish helps somebody with a form they did not send.',
      'Sales and Dispatch: a To do tells you when an email to a client, a crew company or a lead does not arrive. Call them.',
      'Sales and Admin: a lead nobody has taken is announced again every hour in the daytime.',
      'Admin: announce a change of the terms to every crew company on Old crew list. See Emails that do not arrive on Logs.',
      'Crew companies get one email on Monday with their week. Clients get the crew and the address in their reminder, and a second one on the morning.'
    ] },
  { release: 'p2027-01-01-set-prices', date: '2027-01-01', summary: 'Outside windows, gutters and snow have a set price.',
    items: [
      'Clients book these three by themselves: outside windows and gutters from $150, snow from $60 a visit, before HST.',
      'Inside windows, other services, homes over 4,000 sq ft and commercial sites still come to you for a quote.',
      'Admins: change a price, or the words that say what it covers, under Services.'
    ] },
  { release: 'p2027-01-01-book-by-service', date: '2027-01-01', summary: 'Clients can book a service with a set price by themselves.',
    items: [
      'Admins: under Services, a starting price with a spread of 0 is a set price. The client sees it, picks the day and signs.',
      'You get a notice that says "Priced and sent by itself". There is nothing to price and no follow-up To do.',
      'Every other request comes to you as before.'
    ] },
  { release: 'p2026-12-27-greetings-on', date: '2026-12-27', summary: 'Holiday greetings are on, with a small code.',
    items: [
      'Clients who agreed to our emails get one greeting on the day of each holiday. The code works once for each client.',
      'Admins: stop or change them under Promo codes, Holiday greetings.',
      'Nothing goes out while our mailing address in Settings is empty.'
    ] },
  { release: 'p2026-12-26-caller-address', date: '2026-12-26', summary: 'Add the email address of a caller to their lead.',
    items: [
      'Sales: a lead who called and left no email address has a field for it now, on the website and in the app. Ask for it, type it and press Save email address. Then build the quote.'
    ] },
  { release: 'p2026-12-27-emails', date: '2026-12-27', summary: 'Emails to our addresses show up as leads and get an answer.',
    items: [
      'An email a client sends to hello, support, billing or privacy is a new lead that says it came by email. It gets the first answer by itself, like a form. You take over what needs a person.',
      'The note on the lead says which number of theirs they name. If the number is not theirs, tell them nothing about it.',
      'A new lead gets its first answer in one to two minutes.'
    ] },
  { release: 'p2026-12-26-own-todos', date: '2026-12-26', summary: 'Your To do list shows the work of your own desk.',
    items: [
      'You see the To dos of your desk, the ones given to you and the ones for everybody. Admins see all. The number on Overview is the number in the list.',
      'Dispatch: a change a client asked for closes by itself once the job is done. If the crew worked longer, add the charge on the job.',
      'Finance: a payout above your limit goes to an Admin by itself.'
    ] },
  { release: 'p2026-12-26-chat-cards', date: '2026-12-26', summary: 'The live chat shows services as cards, and you see what a visitor liked.',
    items: [
      'A visitor who asks what we have gets cards with View, Ask about this, I like it and Not for me.',
      'Open the chat: Likes and Not for them stand beside it. Offer what they liked.'
    ] },
  { release: 'p2026-12-26-on-time', date: '2026-12-26', summary: 'No chat waits in silence, and phones rest at night.',
    items: [
      'Sales and Admin: a chat with no answer for an hour gets one short message from us, and every Admin an alert. It still waits for your answer.',
      'Dispatch: phone alerts to clients and crews that can wait leave at 8 a.m. Urgent ones, such as a cancelled job, ring at any hour. An email that comes too late to be true is not sent.',
      'Sales: on a phone each line of a quote now shows its quantity and price, one box under the other.',
      'Crews see their own payout for a job everywhere, never what the client pays.',
      'Everyone: type to find a choice in every long drop-down list, on the website and in the app.',
      'Admin: change the hours in Settings, under texts, and the chat time under leads.'
    ] },
  { release: 'p2026-12-26-price-check', date: '2026-12-26', summary: 'A price far below the quote is checked before it goes out.',
    items: [
      'Sales: a hand-set price more than 30 percent below the lines of the quote needs an Admin. So do line prices cut that much after the quote is sent.',
      'Dispatch and Finance: more than 30 percent off a job, all discounts together, needs an Admin.',
      'Admin: change the percent in Settings, under Quotes.'
    ] },
  { release: 'p2026-12-26-follow-up', date: '2026-12-26', summary: 'Turn a call or a message into a quote faster, and undo what an agent changed.',
    items: [
      'Sales: after a call, press what came of it. The lead moves on, and a To do opens when it is time to call again.',
      'Sales: Make a quote on a lead opens a draft quote, also when they only sent a message.',
      'Sales: a form a visitor started and did not send is now a lead, Unfinished form. Reach out once and offer to finish it with them. It starts when an Admin approves the new privacy policy.',
      'Admins: Agent switches lists what each agent changed, with Undo.'
    ] },
  { release: 'p2026-12-26-lists', date: '2026-12-26', summary: 'Every long list can be searched, filtered and sorted.',
    items: [
      'Everyone: a list with 8 rows or more has a box to find a row, filters such as Status, Service or Crew, and a sort.',
      'Your sort stays yours, on every device. Your filters stay on this device until you press Show all.',
      'A long list opens with 50 rows. Press the line at its foot to see the rest.'
    ] },
  { release: 'p2026-12-26d', date: '2026-12-26', summary: 'Say it instead of typing it, in the phone app.',
    items: [
      'Everyone: under each long box in the app, press Speak instead of typing and read the words before you save. This needs the next version from the store.',
      'Dispatch: a crew with no signal still opens the jobs it opened before, with the address and the checklist. How to get in is not kept on the phone, so they read it before they leave.',
      'Clients see their jobs with no signal too, with the time they were loaded. Paying waits for a signal.'
    ] },
  { release: 'p2026-12-26-suppliers', date: '2026-12-26', summary: 'Subcontractors join step by step, and their prices stand side by side.',
    items: [
      'A company that joins sees the one thing to do now, why and how long it takes. It gets a reminder email after 2, 5 and 10 days. After the last one, Dispatch gets a To do to call.',
      'Dispatch: the page of a company shows whose turn it is, what is missing and what to say. Press Email a reminder, once a day.',
      'Dispatch, Finance and Admin: Supplier prices compares what companies ask for one job. Paste an email or add a PDF, check what the page read, then confirm the price.',
      'Admin: make one company the first choice. It is offered each new job it can do. A company you choose by hand stays.'
    ] },
  { release: 'p2026-12-26-sign-docs', date: '2026-12-26', summary: 'Send any PDF to be signed, and get it back with its certificate.',
    items: [
      'Sales, Dispatch, Finance and Admin: open Documents to sign, add a PDF and up to 10 people. Type a name to find a client, a subcontractor or a referral partner. The page finds the places to fill in and to sign.',
      'Each person gets an email with a private link and signs on a phone or a computer. Send a reminder from its page, once a day at most. When all have signed, everyone gets the signed PDF with its certificate.',
      'Write what your desk does next: it becomes a To-do once the last person has signed.',
      'A quote is still signed on its own page.'
    ] },
  { release: 'p2026-12-26c', date: '2026-12-26', summary: 'A greeting for clients on every holiday, ready to switch on.',
    items: [
      'Admin: Promo codes has Holiday greetings. It is off. When you switch it on, each client who agreed to offers gets one email on the day, with a small code.',
      'Sales: a greeting code works once for each client, up to a set amount, and is never added to another discount.'
    ] },
  { release: 'p2026-12-26b', date: '2026-12-26', summary: 'Change a quote or a price without withdrawing it first, with or without an email.',
    items: [
      'Sales: change a quote that is out and save it. The client gets the new version at once, with your note, and an old pay link stops working.',
      'Dispatch and Finance: Change the price on a job adds to it or takes off it. The open invoice follows. After payment, less becomes one refund that waits on Approvals.',
      'Everyone: untick Tell the client by email to save quietly. The quote or job says it was not emailed, and Email it now sends it.',
      'Approvals: who lowers a price asks for its refund, so a large one waits for another person. If the amount changed since you opened the page, you check it again.',
      'Finance: a client can say an e-Transfer was sent. You get a To-do to check the bank, and recording the payment closes it.',
      'Finance: a card could not take a refund? Send it by e-Transfer and record it on Approvals, beside the refund that failed.'
    ] },
  { release: 'p2026-12-26a', date: '2026-12-26', summary: 'The live map answers in seconds, and the phone app has a new bar at the top.',
    items: [
      'Sales and Admin: a visitor shows on the live map within seconds of opening the site, on the website and in the app.',
      'Everyone: in the app, Search, Alerts and Guide me stand at the top of each tab. The dots hold Settings, and the arrows switch between your portals.',
      'Everyone: add up to 6 pictures to a bug report and press Send. You can leave the page: the report goes out when they are in.'
    ] },
  { release: 'p2026-12-25l', date: '2026-12-25', summary: 'Clients can sign in to their account.',
    items: [
      'Sales and Dispatch: a client opens My Account, types the email address we have for them and gets a one-use link. It works for 15 minutes, on any device. There is no password.',
      'No email? Ask them to check spam and that they typed the address on their quote. They can ask five times an hour.'
    ] },
  { release: 'p2026-12-25k', date: '2026-12-25', summary: 'See which jobs are Good to go, and hear about a job that is not ready before it starts.',
    items: [
      'Dispatch: Check-ins and each job say Good to go or Not yet, with what is missing. A crew cannot start a job the client has not confirmed.',
      'Dispatch: a job near its start that is not ready, a crew that has not started, or somebody who writes that nobody is here opens a To-do. The alert comes back until somebody closes it.',
      'Dispatch and Admin: when a crew is taken on a day, the schedule form shows the nearest free days and times. Press one to pick it.'
    ] },
  { release: 'p2026-12-25j', date: '2026-12-25', summary: 'One To do for each person, and To dos that close by themselves.',
    items: [
      'Two reasons to contact the same person now make one To do. The other reason shows after "Also:". Do them all in one contact.',
      'Work an agent handed back closes by itself once somebody answered the person.',
      'A To do goes to the role that can do it. An Admin only gets what no other role may do.',
      'You get an alert when an Admin says yes or no to a refund you asked for.',
      'Admins: a bug report opens again if the fault comes back after the fix.'
    ] },
  { release: 'p2026-12-25i', date: '2026-12-25', summary: 'Pick many photos at once and carry on while they send.',
    items: [
      'Dispatch and Finance: on a job, pick all the photos of a fee or a damage claim together. You can open another page: the evidence saves by itself when they arrive.',
      'Dispatch: a crew that presses Job done with photos still sending is done when the last one is in, so a job is never done without its photos.',
      'Everyone: a line at the foot of the screen says what is still on its way. Signing out takes waiting photos off the device.'
    ] },
  { release: 'p2026-12-25h', date: '2026-12-25', summary: 'A number goes away once somebody opened the thing, and a pay link opened again still takes the payment.',
    items: [
      'Everyone: open an alert, or the page it is about, and it is read on all your devices.',
      'Sales and Dispatch: when one of you opens a waiting chat, its number goes away for the whole team. It comes back if the visitor writes again.',
      'Finance and Admin: a client whose card form does not open sees it at once and can load it again. You get one To-do for that payment.'
    ] },
  { release: 'p2026-12-25g', date: '2026-12-25', summary: 'To-dos go to the people who can act on them, and the phone widget says what is late.',
    items: [
      'Admin: To-dos about bug reports, crashes, self-healing and AI spend show to Admins, and to the person you give one to.',
      'Dispatch and Admin: the phone app widget says how many jobs are late. A job is late when its arrival time is over and nobody has set off.',
      'Everyone: hold the widget on an iPhone and tap Edit Widget to pick what it shows. Phone numbers read as (416) 555-0144 on every page.'
    ] },
  { release: 'p2026-12-25f', date: '2026-12-25', summary: 'Offer emails have their own switch in Settings.',
    items: [
      'Admin: Send offer emails is off. Birthday codes, prize reminders and seasonal reminders go out only after you switch it on.',
      'Everyone: the phone app widgets use the CleanGuys colours.'
    ] },
  { release: 'p2026-12-25e', date: '2026-12-25', summary: 'The phone app shows the day on the Home Screen and the Lock Screen.',
    items: [
      'Everyone: the app has a widget with today\'s jobs and what waits for your role. Hold the app icon for your most used pages. The app is not in the stores yet.',
      'Dispatch: a client sees on the Lock Screen when their crew is on the way and at work. A crew sees its job timer and how long an offer stays open.',
      'Sales and Dispatch: a client\'s reminder now reaches their phone the day before the job, and goes away when the job is cancelled.'
    ] },
  { release: 'p2026-12-25d', date: '2026-12-25', summary: 'Pages no longer reload by themselves, and the site works on older phones.',
    items: [
      'Everyone: after an update a line says the site was just updated. Press Refresh when you are ready.',
      'Finance: when the bank returns a refund that already went through, a To-do asks you to pay the person another way. The books stay as they are.',
      'Finance: Disputes lists only disputes of CleanGuys payments.',
      'Clients on older phones see the whole site. Pages start at the same left edge, and large text stays in its place.'
    ] },
  { release: 'p2026-12-25c', date: '2026-12-25', summary: 'A refund with no clear answer is checked again, never sent twice.',
    items: [
      'Finance and Admin: a refund the card company has not answered stays on Approvals with a To-do. Press Check again: it is never sent twice.',
      'Finance: a refund that fails later shows as failed on the job and opens a To-do.'
    ] },
  { release: 'p2026-12-25b', date: '2026-12-25', summary: 'Release 4.3: one menu, a better quote form, gift cards, referral partners and the crew\'s day.',
    items: [
      'Everyone: one menu in groups (Today, Clients, Jobs, Money, Growth, Help) on phone, tablet and computer. The pages you open most sit at the foot of a phone.',
      'Sales: a quote request can hold several services, answers about the property, photos and access notes. The quote starts with one line for each service.',
      'Sales and Finance: Referral partners lists people who send clients, their code and what they earn. Finance prepares each payout.',
      'Sales and Finance: Gift cards looks a card up, sends it again or records a payment for one. The site sells them once an Admin turns them on.',
      'Dispatch: a finished job without a before or after photo opens a To-do and reminds the crew. A job in weather it cannot take shows in amber with the next fine day.',
      'Dispatch: a client can report a problem after a job. Answer it on Problems, or book a free visit to make it right.',
      'Clients have a friend link, a rating after the job, book again and their documents in one place. Crews see their whole day on one screen, and their own site has a Free and a Pro plan.',
      'Admin: turn on gift cards and seasonal reminders in Settings, and fill in the estimate rates on Services to show a price range on the quote form.'
    ] },
  { release: 'p2026-11-20', date: '2026-11-20', summary: 'Fees carry their evidence, and claims, disputes, listings and data checks have their own pages.',
    items: [
      'Dispatch and Finance: a no-show, lockout, extra time or damage fee is billed only with its evidence. Damage claims are decided on the job.',
      'Finance: Disputes builds the evidence pack and warns you before the due date.',
      'Sales: every lead says where it came from, and a repeat merges into the earlier lead in one step.',
      'Sales and Dispatch: Listings writes a post for contractors or clients and counts what it brings in.',
      'Everyone: a pop-up names what looks wrong on a record. Choose your emails on Alerts, and join the groups on Work chats.',
      'Everyone: an account not used for 5 days in a row is suspended, with a warning on day 3. Press Ask for my access back.'
    ] },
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
