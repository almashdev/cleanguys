// The sentence banks of the writing kit, written for CleanGuys. Slots: {service} {Service} {place} {region} {area}.
// Keep every sentence true for every page: no counts, no prices, no dates, no claims about a place. Plain words,
// short sentences, positive wording, no long dashes.
export const INTRO: readonly string[] = [
  'Looking for {service} in {place}? CleanGuys looks after the outside of homes and businesses across the Greater Toronto Area, and {place} is part of the area our crews cover. This page explains what the service includes, how a visit works and how to get a written quote for your property.',
  'CleanGuys offers {service} in {place} for houses, townhomes, condos and commercial buildings. You tell us about the property, we send a written quote, and a crew does the work on the date you choose. Here is what to expect from start to finish.',
  '{Service} in {place} is one of the exterior services CleanGuys provides across the GTA. Whether it is a single home or a row of storefronts, the steps are the same: a clear quote first, then a crew that arrives ready to work. Read on for the details.',
  'If your property in {place} needs {service}, CleanGuys can help. We work on homes and businesses throughout {region} and the wider GTA. Below you will find what the service covers, how we plan a visit and the quickest way to ask for an estimate.',
  'Homeowners and property managers in {place} ask CleanGuys for {service} when the outside of a building needs attention. We quote every job in writing before any work starts. This page walks through the service, the visit and the quote request.',
  'CleanGuys brings {service} to {place} with the same approach we use everywhere in the GTA: look at the property, agree a price in writing, and do the work properly. Here is how the service works for a home or a business in {place}.'
];
export const INCLUDES_LEAD: readonly string[] = [
  'A typical {service} visit can include:',
  'Depending on the property, the work may cover:',
  'Here is what {service} usually covers:',
  'Your quote lists exactly what is included. Common items are:',
  'Most {service} jobs in {place} include some of the following:'
];
export const PROPERTY: readonly string[] = [
  'Every property is different, so the quote is based on yours. The size of the building, the number of storeys and how easy it is to reach the work area all shape the price. Photos help: reply to your confirmation email with a few and we attach them to your request.',
  'We quote for the property in front of us. A bungalow, a three-storey home and a plaza each need a different plan, and the quote says what that plan is. If access is tight or there is something unusual, mention it in the form so the crew arrives prepared.',
  'The form asks for the property type and the address so we can quote properly. Tell us about anything that affects the work, such as a steep driveway, a locked gate or a pet in the yard. Details in the request mean fewer questions later.',
  'Homes and commercial buildings are both welcome. For a business, tell us the hours that suit you and we plan the visit around them. For a home, tell us if someone needs to be there. Either way the quote spells out what will be done.',
  'A good quote starts with good details. Give us the address, the kind of building and what you would like done. If you are not sure what you need, say so in the notes and we will suggest the right service for the property.'
];
export const LOCAL: readonly string[] = [
  '{place} is inside the area CleanGuys serves, together with the rest of {region} and neighbouring parts of the GTA. When you send a request the form checks your city and postal code and tells you right away whether the address is covered.',
  'Our crews cover {area}, along with nearby communities across the GTA. Enter your city or postal code in the form and you will know at once whether we can come to you. If an address is outside the area we still save the request.',
  'We serve {place} as part of our GTA service area. The quote form confirms coverage from your city and postal code as soon as you send it, so there is no waiting to find out whether we work on your street.',
  'CleanGuys works throughout {region}, including {place}. Coverage is checked when you send the form. An address just outside the area is saved too, and we contact you if we can fit it in.',
  'Not sure whether we come to your part of {place}? Send the form with your postal code. It checks the service area for you and shows the answer on the next screen.'
];
export const SEASONAL: readonly string[] = [
  '{Service} is seasonal work, so timing matters. Ask early in the season and you have more choice of dates. Put your preferred date in the form and we plan around it where we can.',
  'Because {service} depends on the season, demand comes in waves. A request sent ahead of the rush is easier to schedule. The form has a preferred date field for exactly that reason.',
  'This is a seasonal service. Tell us when you would like the work done and whether the date is flexible. A flexible date is the easiest to fit in when the season is busy.'
];
export const YEAR_ROUND: readonly string[] = [
  'We take {service} requests through the working season, weather permitting. Put your preferred date in the form. If the weather turns, we contact you to move the visit to the next good day.',
  'Outdoor work depends on the weather. Choose a preferred date in the form and we work to meet it. When rain or cold gets in the way we reschedule with you, never without telling you.',
  'Pick a date that suits you when you send the form. {Service} is outdoor work, so now and then the weather decides. If a visit has to move we let you know and agree a new date.',
  'You choose the preferred date and we confirm it with your quote. Outdoor jobs can shift with the weather, and when that happens you hear from us first.'
];
export const HOW: readonly string[] = [
  'Asking for a quote takes about a minute. You get a confirmation email with a request number and a private link that shows the status of your request. We reply with a written quote within one business day.',
  'The quote request is free and creates no obligation. After you send it, an email confirms we have it and gives you a link to check on it. A job is booked only when you accept the written quote and we confirm a date.',
  'Send the form and you receive a request number by email straight away. A member of our team reviews every request and replies with a written quote within one business day. You decide after that, with no pressure.',
  'Once the form is sent, your request number arrives by email with a link to follow its status. We review it and send a written quote within one business day. Nothing is booked until you say yes.'
];
export const CLOSING: readonly string[] = [
  'Ready when you are: use the form on this page to ask for {service} in {place}, or call us if you would rather talk it through.',
  'To get started, fill in the form below with your address in {place}. Prefer the phone? Our number is on this page.',
  'Send your request for {service} in {place} with the form below. Questions first? Call or message us and we will help.',
  'The form below is the fastest way to get a price for {service} in {place}. You can also call us during business hours.',
  'Ask for your free estimate with the form on this page. If you have a question about {service} in {place}, we are a call away.'
];
export const STEPS: ReadonlyArray<readonly string[]> = [
  ['Send the quote request with your address and the service you need.', 'Get your request number by email, then a written quote within one business day.', 'Accept the quote and agree a date.', 'The crew does the work and you get a message when it is done.'],
  ['Tell us about the property in the form.', 'We review the request and email a written quote.', 'You accept and we confirm the visit date.', 'A crew arrives on the day and completes the job.'],
  ['Fill in the form: service, property and preferred date.', 'Receive a confirmation with a link to follow your request.', 'Review the written quote we send.', 'Book the date and leave the rest to the crew.'],
  ['Request a free estimate for {service} in {place}.', 'We check the service area and prepare your quote.', 'Say yes to the quote to book.', 'We do the work on the agreed date.']
];
// What is true of the service itself, wherever it is done. Several per service so sibling pages differ.
export const SERVICE_NOTES: Record<string, readonly string[]> = {
  'window-cleaning': [
    'Clean windows change how a building looks from the street and how much light gets inside.',
    'Window cleaning covers the glass and, when you ask for it, the frames, sills and screens as well.',
    'We clean exterior glass on homes and storefronts, and interior glass on request.',
    'Hard water marks and built-up grime take more than a quick rinse, so tell us if the glass has not been cleaned for a while.',
    'For upper storeys, say how many floors the building has so the crew brings the right equipment.',
    'After construction or renovation, glass often carries dust, paint specks and stickers. Mention it and we plan for the extra time.'
  ],
  'gutter-cleaning': [
    'Gutters, also called eavestroughs, carry rain and meltwater away from the roof and the foundation.',
    'When gutters fill with leaves and grit, water spills over the edge instead of running to the downspouts.',
    'A gutter cleaning clears the troughs by hand or by vacuum and checks that each downspout runs free.',
    'Many owners clean gutters after the leaves fall and again once the spring thaw is over.',
    'Tell us how many storeys the roofline is and whether trees hang over it, because both affect the time needed.',
    'If a downspout is blocked or a section is sagging, mention it in the notes so the crew looks at it first.'
  ],
  'pressure-washing': [
    'Pressure washing lifts dirt, moss and stains from hard surfaces such as driveways, patios, walkways and steps.',
    'Different surfaces need different pressure: concrete can take more than wood, and siding needs a gentler wash.',
    'Tell us which surfaces you want cleaned and roughly how large they are, and the quote will cover each one.',
    'A wash before sealing or painting gives the new coat a clean surface to hold on to.',
    'Interlock, concrete and stone each show grime in their own way, and each cleans up well with the right method.',
    'For a storefront or a plaza, we can wash walkways and entrances outside opening hours.'
  ],
  'driveway-sealing': [
    'Sealing puts a protective coat on an asphalt driveway against water, road salt and sun.',
    'A driveway is cleaned first so the sealer bonds to the surface instead of to the dirt.',
    'Sealer needs dry weather and time to cure, so plan to keep cars off the driveway for a while after the visit.',
    'Cracks let water in under the asphalt. Tell us about any you can see so the quote covers filling them.',
    'Fresh sealer also evens out the colour of an older driveway and makes it look cared for.',
    'Give us the rough length and width of the driveway, or a photo, and the quote will be more exact.'
  ],
  landscaping: [
    'Landscaping covers the regular care that keeps a yard tidy: mowing, edging, trimming and looking after the beds.',
    'Some clients want a one-time tidy and others want a regular schedule through the growing season. The form has room to say which.',
    'Tell us what the yard needs, such as lawn care, hedge trimming or garden bed work, and we quote for exactly that.',
    'For a business, a neat frontage is part of the welcome. We can keep a regular schedule so it always looks ready.',
    'A photo of the yard helps us understand the size and the shape of the work.',
    'If there is a gate, a slope or a pet to plan around, add it to the notes.'
  ],
  'snow-removal': [
    'Snow removal clears driveways, walkways, steps and parking areas after a snowfall.',
    'Many clients arrange snow clearing for the whole winter so the plan is in place before the first storm.',
    'Tell us what needs clearing: the driveway, the path to the door, the sidewalk, or a lot.',
    'For a business, clear and salted entrances matter on the first morning after a storm. Tell us your opening hours.',
    'Salting can be added to clearing where ice is a concern. Ask for it in the notes.',
    'Mark anything hidden under the snow, such as curbs or garden edges, so the crew can work around it.'
  ],
  'junk-removal': [
    'Junk removal means we load the items you no longer want and take them away.',
    'Furniture, appliances, renovation debris and yard waste are all common loads.',
    'List what needs to go, or send a photo of the pile, and the quote will match the load.',
    'Tell us where the items are, such as a garage, a basement or the curb, so the crew plans the carrying.',
    'After a move, a renovation or a clear-out, one visit can take the whole lot.',
    'If something is heavy or awkward, such as a piano or a hot tub, mention it so enough hands arrive.'
  ],
  'leaf-cleanup': [
    'Leaf cleanup gathers fallen leaves from the lawn, the beds and the hard surfaces, then bags and removes them.',
    'A thick layer of leaves left over winter can smother a lawn, which is why many owners clear them in the fall.',
    'Tell us the rough size of the yard and how many large trees stand over it.',
    'Leaves often fall in more than one wave, so say whether you want one visit or two.',
    'We can pair leaf cleanup with a gutter cleaning, since the same leaves end up in both places.',
    'If the leaves need to go to the curb in paper bags for collection, or be taken away, note which you prefer.'
  ],
  'spring-cleanup': [
    'A spring cleanup clears what winter leaves behind: branches, old leaves, grit and matted grass.',
    'It is the visit that gets a yard ready for the growing season.',
    'Tell us what the yard needs most, such as raking, bed clearing, edging or a first mow.',
    'Sand and salt left by winter often collect along the driveway and the walks, and a cleanup takes them away.',
    'A photo of the yard as it looks now helps us quote without a visit.',
    'Many clients follow a spring cleanup with a regular schedule for the season. Ask about it in the notes.'
  ],
  default: [
    'Tell us what the property needs and we will suggest the right service.',
    'Every job starts with a written quote, so you know the price before any work begins.',
    'A photo of the property helps us quote accurately.',
    'Homes and businesses are both welcome.'
  ]
};
