import type { AnswerPage } from '@almash/kit/answers';

// The questions buyers ask search engines and AI assistants, each with its own page at /answers/<slug> (almash REQ-152). The
// questions are fixed: ChatGPT, Gemini and Claude are asked the same ones every week (almash docs/seo/found-online.md). Every
// fact here stands elsewhere on the site (services.ts, faq.ts, the service and commercial pages). No price is published.
const ASK = ['Ask for a free estimate online and add up to six photos.', 'Get a written quote by email within one business day, with each service on its own line.', 'Pick a date, sign the agreement online and get the arrival window by email.', 'See before and after photos when the crew is done, then pay the invoice by card, e-transfer or cheque.'];
const INSURED = 'Every crew company shows proof of liability insurance and its WSIB papers before it gets a job. When a document expires, it gets no new jobs until it is renewed.';
const how = { heading: 'How to book', steps: ASK };

export const ANSWERS: readonly AnswerPage[] = [
  {
    slug: 'window-cleaning-houses-toronto', question: 'Who does window cleaning for houses in Toronto?',
    title: 'Window Cleaning for Houses in Toronto', description: 'CleanGuys cleans house windows across Toronto, inside and outside, with screens, frames and sills. Free written quote within one business day.',
    answer: 'CleanGuys cleans windows for houses across Toronto and the GTA: outside, inside or both, with frames, sills and screens on the same visit. The company has served the area since 2018, crews are insured, and a free written quote comes within one business day.',
    parts: [
      { heading: 'What the visit covers', points: ['Glass cleaned outside, inside or both', 'Screens cleaned and checked', 'Frames and sills wiped down', 'Hard water marks treated, when your quote lists it', 'Cleaning after a renovation or a build'] },
      { heading: 'What the price depends on', text: 'The number of windows, the storeys, how easy the glass is to reach and its condition. Tell us the storeys so the crew brings the right ladders and poles.' },
      how, { heading: 'Insurance', text: INSURED }],
    links: [['Get a free estimate', '/quote'], ['Window cleaning in Toronto', '/services/window-cleaning/toronto'], ['All about our window cleaning', '/services/window-cleaning'], ['How it works', '/how-it-works']]
  },
  {
    slug: 'best-gutter-cleaning-mississauga', question: 'What is the best gutter cleaning company in Mississauga?',
    title: 'Choosing a Gutter Cleaning Company, Mississauga', description: 'What to check before you book gutter cleaning in Mississauga: insurance, downspouts, photos and a written price, and how CleanGuys does each of them.',
    answer: 'The best gutter cleaning company for your home is insured, flushes the downspouts as well as the troughs, shows photos and gives the price in writing. CleanGuys does all four in Mississauga and has worked across the GTA since 2018. Quotes are free and arrive within one business day.',
    parts: [
      { heading: 'Four things to check', points: [`Insurance: ${INSURED}`, 'Downspouts: all of them are flushed and checked, because a clean trough with a blocked downspout still overflows.', 'Proof: you get photos from before and after the work.', 'Price: one written quote, and you pay after the job is done. Only larger jobs take a deposit.'] },
      { heading: 'What CleanGuys does on a visit', points: ['Leaves and debris taken out of every eavestrough', 'Downspouts flushed', 'The gutter system inspected', 'Minor repairs and resealing', 'The ground cleaned up'] },
      { heading: 'How often', text: 'At least twice a year: late spring and late fall. A roof under tall trees may need a third visit.' }, how],
    links: [['Get a free estimate', '/quote'], ['Gutter cleaning in Mississauga', '/services/gutter-cleaning/mississauga'], ['CleanGuys in Mississauga', '/locations/mississauga'], ['Questions and answers', '/faq']]
  },
  {
    slug: 'pressure-wash-driveway-vaughan', question: 'Who can pressure wash my driveway in Vaughan?',
    title: 'Driveway Pressure Washing in Vaughan', description: 'CleanGuys pressure washes driveways, walkways and patios in Vaughan. The pressure is set for the surface, stains are treated first. Free written quote.',
    answer: 'CleanGuys pressure washes driveways in Vaughan, for homes and businesses. The crew sets the pressure for the surface, treats tough stains first, and can wash the walkway, patio, deck or siding on the same visit. You get a free written quote within one business day.',
    parts: [
      { heading: 'What we wash', points: ['Driveways and walkways', 'Patios and decks', 'Siding and outside walls', 'Fences'] },
      { heading: 'The right pressure', text: 'Low for wood decks and soft siding, higher for concrete and stone. Tell us the material or send a photo, and the crew plans the wash around it.' },
      { heading: 'Washing and sealing', text: 'For an asphalt driveway you can ask for sealing too. Both go on one quote, each on its own line.' }, how],
    links: [['Get a free estimate', '/quote'], ['Pressure washing in Vaughan', '/services/pressure-washing/vaughan'], ['Driveway sealing', '/services/driveway-sealing'], ['CleanGuys in Vaughan', '/locations/vaughan']]
  },
  {
    slug: 'driveway-sealing-gta-cost', question: 'Who does driveway sealing in the GTA and what does it cost?',
    title: 'Driveway Sealing in the GTA and Its Cost', description: 'CleanGuys seals asphalt driveways across the GTA. See what moves the price, the best months and how long it cures. The written quote is free.',
    answer: 'CleanGuys seals asphalt driveways across Toronto and the GTA. The cost depends on the size of the driveway, the cracks to fill and any oil or weeds to clean off, so each one is priced in writing. The quote is free and arrives within one business day.',
    parts: [
      { heading: 'What moves the price', points: ['Size: a longer or wider driveway takes more sealer. Say how many cars it holds.', 'Cracks: they are filled before the sealer goes on.', 'Oil and weeds: both have to come off, or the coat will not hold.', 'Edges: walks, curbs and garage doors are edged by hand.'] },
      { heading: 'When to do it', text: 'May to September. Sealer cures best on a warm, dry surface. Every two to three years is common for asphalt, and new asphalt needs time to harden first.' },
      { heading: 'After the crew leaves', text: 'Curing takes 24 to 48 hours. Keep cars and feet off the surface until the crew tells you it has cured.' }, how],
    links: [['Get a free estimate', '/quote'], ['Driveway sealing', '/services/driveway-sealing'], ['Driveway sealing in Toronto', '/services/driveway-sealing/toronto'], ['CleanGuys in Toronto', '/locations/toronto']]
  },
  {
    slug: 'snow-removal-driveway-etobicoke', question: 'Who does snow removal for a home driveway in Etobicoke?',
    title: 'Home Driveway Snow Removal in Etobicoke', description: 'CleanGuys clears home driveways, walkways and steps in Etobicoke, with salt if you want it. Pay per visit or for the whole winter. Free quote.',
    answer: 'CleanGuys clears snow from home driveways in Etobicoke, with the walkway, steps and entrance included in the quote if you want them. You can pay per visit or for the whole winter, and salt or ice melt can be added. The written quote is free.',
    parts: [
      { heading: 'What the crew clears', points: ['Driveways and walkways', 'Steps and entrances', 'Parking lots, for businesses', 'Salt or ice melt to cut the risk of a slip'] },
      { heading: 'Per visit or for the season', text: 'Ask for either price. Many people arrange the season before the first storm, so the crew already knows the property.' },
      { heading: 'What to tell us', text: 'How many cars the driveway holds, where the snow can go, and if there are steps or a side path to clear. A photo helps us price it without a visit.' }, how],
    links: [['Get a free estimate', '/quote'], ['Snow removal in Etobicoke', '/services/snow-removal/etobicoke'], ['All about our snow removal', '/services/snow-removal'], ['CleanGuys in Etobicoke', '/locations/etobicoke']]
  },
  {
    slug: 'junk-removal-toronto', question: 'Who does junk removal in Toronto?',
    title: 'Who Does Junk Removal in Toronto', description: 'CleanGuys takes furniture, appliances, electronics and renovation debris from Toronto homes and businesses, from one item to a full cleanout. Free quote.',
    answer: 'CleanGuys removes junk from homes and businesses in Toronto, from a single item to a full property cleanout. The crew does the lifting, loads the truck, hauls it away and sweeps up. List what has to go, add a photo, and a free written quote comes within one business day.',
    parts: [
      { heading: 'What we take', points: ['Furniture and appliances', 'Renovation and construction debris', 'Electronics', 'Yard waste and general household junk', 'Full property and estate cleanouts'] },
      { heading: 'What the price depends on', text: 'How much there is: one or two items, a quarter, half or a full truck, or more. Stairs and heavy pieces matter too, so mention them.' }, how, { heading: 'Insurance', text: INSURED }],
    links: [['Get a free estimate', '/quote'], ['Junk removal in Toronto', '/services/junk-removal/toronto'], ['All about our junk removal', '/services/junk-removal'], ['Questions and answers', '/faq']]
  },
  {
    slug: 'windows-gutters-pressure-washing-one-company', question: 'Which one company does windows, gutters and pressure washing in Toronto?',
    title: 'Windows, Gutters and Washing: One Company', description: 'CleanGuys does window cleaning, gutter cleaning and pressure washing in Toronto on one request and one quote, with six more exterior services.',
    answer: 'CleanGuys does all three in Toronto: window cleaning, gutter cleaning and pressure washing, on one request and one written quote. Each service has its own line, so you can take any of them off before you accept. The quote is free and comes within one business day.',
    parts: [
      { heading: 'Why one visit works', text: 'The ladders are already up for the gutters when the windows are done, and the driveway can be washed after the debris is down. You deal with one company, one agreement and one invoice.' },
      { heading: 'Everything you can add', points: ['Window cleaning', 'Gutter cleaning', 'Pressure washing', 'Driveway sealing', 'Landscaping', 'Snow removal', 'Junk removal', 'Leaf cleanup', 'Spring cleanup'] },
      how, { heading: 'Insurance', text: INSURED }],
    links: [['Get a free estimate', '/quote'], ['All nine services', '/services'], ['Window cleaning', '/services/window-cleaning'], ['Gutter cleaning', '/services/gutter-cleaning'], ['Pressure washing', '/services/pressure-washing']]
  },
  {
    slug: 'storefront-window-cleaning-toronto', question: 'Who cleans storefront windows for businesses in Toronto?',
    title: 'Storefront Window Cleaning in Toronto', description: 'CleanGuys cleans storefront, restaurant and office windows in Toronto around your opening hours, for one location or several. Free written quote.',
    answer: 'CleanGuys cleans storefront windows for shops, restaurants and offices in Toronto, early in the morning, in the evening or on weekends, so your customers are not disturbed. One location or several can go on the same request. Crews are insured and the written quote is free.',
    parts: [
      { heading: 'What a business gets', points: ['A visit time that suits your opening hours', 'One contact for all your locations in the GTA', 'The same written checklist on every visit, with before and after photos', 'An invoice that lists the work line by line, paid by card, e-transfer or cheque'] },
      { heading: 'Regular visits', text: 'Say how often you want the glass done and we set the visits up ahead of time. Pressure washing, gutters and snow can go in the same contract.' },
      { heading: 'Who we quote for', text: 'Retail stores, restaurants, plazas, offices, condo boards, property managers, apartment buildings and warehouses.' }, { heading: 'Insurance', text: INSURED }],
    links: [['Get a free estimate', '/quote'], ['Commercial services', '/commercial'], ['Window cleaning in Toronto', '/services/window-cleaning/toronto'], ['Contact us', '/contact']]
  },
  {
    slug: 'fall-leaf-cleanup-richmond-hill', question: 'Who does fall leaf cleanup in Richmond Hill?',
    title: 'Fall Leaf Cleanup in Richmond Hill', description: 'CleanGuys rakes, blows, bags and takes away leaves in Richmond Hill, once or several times through the fall. Add gutter cleaning. Free quote.',
    answer: 'CleanGuys does fall leaf cleanup in Richmond Hill. The crew rakes and blows the lawn and beds, clears the walkways, steps and driveway, then bags the leaves and takes them away. Book one visit or several through the fall. The written quote is free.',
    parts: [
      { heading: 'What the visit covers', points: ['Lawns and beds raked and blown', 'Walkways, steps and driveway cleared', 'Leaves bagged and removed', 'Window wells and drain covers cleared'] },
      { heading: 'When to book', text: 'One visit once the trees are bare, or two or three through the fall if your yard has a lot of trees.' },
      { heading: 'Add the gutters', text: 'The leaves on the lawn are usually in the eavestroughs too. Ask for gutter cleaning in the same request and both are done on one visit.' }, how],
    links: [['Get a free estimate', '/quote'], ['Leaf cleanup in Richmond Hill', '/services/leaf-cleanup/richmond-hill'], ['Gutter cleaning', '/services/gutter-cleaning'], ['CleanGuys in Richmond Hill', '/locations/richmond-hill']]
  },
  {
    slug: 'spring-yard-cleanup-oakville', question: 'Who does spring yard cleanup in Oakville?',
    title: 'Spring Yard Cleanup in Oakville', description: 'CleanGuys clears branches, old leaves, salt and grit in Oakville, rakes the lawn and edges the beds, all in one spring visit. Free written quote.',
    answer: 'CleanGuys does spring yard cleanup in Oakville. In one visit the crew clears branches, old leaves, road salt and grit, rakes the lawn, edges the beds and takes the waste away. Ask before the snow is fully gone to get an early date. The quote is free.',
    parts: [
      { heading: 'What the visit covers', points: ['Branches, leaves and winter debris removed', 'The lawn raked and the thatch loosened', 'Garden beds cleared and edged', 'Salt and grit swept from walkways and the driveway', 'All yard waste taken away'] },
      { heading: 'Who it is for', text: 'Homes, townhouse complexes and commercial lots.' },
      { heading: 'Good to add in spring', text: 'Gutter cleaning in late spring, window cleaning once the salt is off, and pressure washing for the driveway and patio.' }, how],
    links: [['Get a free estimate', '/quote'], ['Spring cleanup in Oakville', '/services/spring-cleanup/oakville'], ['Landscaping', '/services/landscaping'], ['CleanGuys in Oakville', '/locations/oakville']]
  }
];
