// REQ-085: the quiet blog at /notes (kit @almash/kit/blog). CleanGuys' part: who writes, what about, which facts, which businesses a
// post may link. The customer side only: nothing here mentions crews recruiting, subcontractors or leads for cleaners (REQ-082).
import type { BlogConfig } from '@almash/kit/blog';

export const NOTES_PATH = '/notes';

export const NOTES: BlogConfig = {
  brandSlug: 'cleanguys', brandName: 'CleanGuys', origin: 'https://cleanguys.ca', basePath: NOTES_PATH, cadenceDays: 3, maxLinks: 2,
  bannedTerms: ['subcontractor', 'sub-contractor', 'free leads', 'join our crew', 'become a cleaner', 'apply to work'],
  personas: [
    { id: 'crew', byline: 'The CleanGuys crew', voice: 'Practical and a little blunt, like someone who has been up a ladder that morning. Talks about what the work is actually like, with small physical details. No salesmanship.' },
    { id: 'office', byline: 'CleanGuys, from the office', voice: 'Patient and clear, like the person who answers the phone and explains the process twice without minding. Short paragraphs, plain words, the occasional dry aside.' }
  ],
  targets: [
    { key: 'ajar', name: 'Ajar', url: 'https://ajar.rent/', topics: ['gear'], anchors: ['borrowing a ladder or a washer from a neighbour', 'a marketplace where people rent things to each other', 'ajar.rent'] },
    { key: 'boook', name: 'Boook', url: 'https://boook.ca/', topics: ['property'], anchors: ['Ontario short-stay properties', 'managing a short-stay property', 'boook.ca'] }
  ],
  topics: [
    { id: 'estimate-to-job', title: 'How an estimate becomes a booked job', brief: 'The five steps from the first form to a finished, paid job.', tags: ['booking'],
      facts: ['Step one is a free estimate: the client chooses the service, describes the property and sends the form. It costs nothing.', 'We reply within one business day with a written quote: the work, the price, the tax and the dates we can do.', 'A quote request creates no obligation.', 'To book, the client picks a date and signs the service agreement online. Larger jobs need a deposit.', 'The crew arrives in the arrival window, takes photos before and after, and reports anything unexpected.', 'The client can follow the job and see the photos in their account.', 'The invoice arrives by email. The client can add a tip for the crew and rate the job.'] },
    { id: 'gutter-clean', title: 'What a gutter clean actually covers', brief: 'The work on a gutter visit, and why it happens twice a year.', tags: ['gutters', 'home'],
      facts: ['A visit removes all debris from the eavestroughs and flushes the downspouts.', 'The crew inspects the gutter system and alerts the client to anything that could become a costly repair.', 'Minor repairs and resealing are included in the visit.', 'All debris on the ground is cleaned up afterwards.', 'We recommend gutter cleaning at least twice a year, in late spring and late fall.', 'Clogged gutters can cause leaks, basement flooding and foundation problems.'] },
    { id: 'windows-in-and-out', title: 'Window cleaning, inside and out', brief: 'What a window visit includes beyond the glass.', tags: ['windows', 'home'],
      facts: ['A visit covers the outside and the inside of the windows.', 'Screens are cleaned and inspected.', 'Frames and sills are wiped down.', 'Hard water stains can be removed.', 'We also clean windows after construction.', 'We work on homes and on commercial buildings.'] },
    { id: 'moving-or-cancelling', title: 'Moving or cancelling a booked job', brief: 'How a client changes a date or cancels, and what happens to the deposit.', tags: ['booking'],
      facts: ['A client can move a job from their account. The price stays the same.', 'Moving a date online is limited in number and not allowed very close to the visit; after that, the client contacts us.', 'Cancelling well ahead costs nothing, and a deposit comes back in full.', 'Cancelling late carries a fee that is taken from the deposit and is never more than the deposit.', 'Weather that stops a visit is handled in the cancellation policy.'] },
    { id: 'pressure-surface', title: 'Why pressure washing is about the pressure you do not use', brief: 'Matching pressure to the surface, and when a small patch is a do-it-yourself job.', tags: ['pressure', 'home', 'gear'],
      facts: ['Our equipment has adjustable pressure settings.', 'The crew chooses the pressure and technique for each material, from a wood deck to concrete.', 'A visit can cover driveways, walkways, patios, decks, siding and fences.', 'Tough stains are pre-treated.', 'Dirt, mould and mildew build up on outdoor surfaces over time.'] },
    { id: 'between-guests-outside', title: 'Keeping a short-stay property tidy outside', brief: 'The outside jobs that matter when a property changes hands every few days.', tags: ['property', 'gutters', 'windows'],
      facts: ['Gutters, windows and driveways are among the first things guests and neighbours notice.', 'A visit can be booked for a single outside job, with no contract.', 'Boook rents properties for short stays in Ontario and also helps owners manage them.', 'The crew takes photos before and after every job.'] }
  ]
};
