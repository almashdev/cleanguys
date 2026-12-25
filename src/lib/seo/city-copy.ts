// The words of the ten city pages. Every figure is a {token} filled from the published data in city.ts, so a sentence cannot
// drift from its source. The rules are read from the municipality's own page (link beside each one) in December 2026.
// General knowledge of the map only (which places are on the lake); no count, price, review or promise about CleanGuys.
export interface CityRule { title: string; text: string; source: string; url: string }
export interface CityCopy {
  lead: string; homes: string; hoodsText: string; season: string;
  /** What the homes, the weather or the rules here mean for a service, most relevant first. The rest are listed after them. */
  notes: ReadonlyArray<readonly [slug: string, text: string]>;
  rules: readonly CityRule[]; hoods: readonly string[];
}
const T_SNOW = { source: 'City of Toronto, clearing snow and ice', url: 'https://www.toronto.ca/services-payments/streets-parking-transportation/road-maintenance/winter-maintenance/clearing-snow-and-ice-from-your-property/' } as const;
const T_NOISE = { source: 'City of Toronto, noise bylaw', url: 'https://www.toronto.ca/city-government/public-notices-bylaws/bylaw-enforcement/noise/' } as const;

export const CITY_COPY: Record<string, CityCopy> = {
  toronto: {
    lead: 'Close to half of Toronto homes are in towers, and many of the rest stand close together on narrow lots. We quote for both: balconies and storefronts, and houses with a lane, a shared drive or barely a metre between walls.',
    homes: '{tower} of Toronto homes sit in buildings of five storeys or more and another {lowrise} in smaller ones. Detached houses are {detached}. So the first thing we ask is who looks after the outside: you, a landlord or a condo corporation.',
    hoodsText: 'These are places in and around the old city. Etobicoke, North York and Scarborough each have a page of their own.',
    season: 'Downtown is the warmest spot on our list: January averages {jan} and November is still {nov}, so autumn work can run a little later than it does up in York Region.',
    notes: [
      ['window-cleaning', 'A semi or row house may only have glass front and back, while a storefront needs it done every few weeks. Tell us the floor and whether the panes open inward.'],
      ['snow-removal', '{snow} cm falls in a normal year. With street parking and small front yards, say where the pile can go before the first storm.'],
      ['gutter-cleaning', 'On attached houses the eavestrough often runs across two owners. Ask next door: doing both sides in one visit avoids sending their leaves back to you.'],
      ['pressure-washing', 'Brick fronts, porches, back lanes and shop entrances take the most city grime. We need an outdoor tap, or a note that there is none.'],
      ['junk-removal', 'With {rent} of households renting, moves are constant. Mention elevators, booking windows and loading rules so the truck fits the slot.'],
      ['driveway-sealing', 'Only a minority of Toronto homes come with a private drive. For a mutual one, both owners should agree on the date before we quote.']
    ],
    rules: [
      { title: 'Sidewalk snow', text: 'After less than 2 cm, the owner clears the sidewalk beside the property within 12 hours of the snow ending. At 2 cm or more the City clears public sidewalks.', ...T_SNOW },
      { title: 'Driveways and steps', text: 'Snow and ice on private driveways, parking spaces, steps, ramps and landings must be cleared within 24 hours of the end of the snowfall.', ...T_SNOW },
      { title: 'Power tools', text: 'Leaf blowers, mowers and similar machines stay off from 7 pm to 8 am on weekdays, and until 9 am on weekends and statutory holidays.', ...T_NOISE }
    ],
    hoods: ['the-annex', 'the-beaches', 'leslieville', 'cabbagetown', 'high-park-north', 'roncesvalles', 'the-junction', 'yorkville', 'rosedale-moore-park', 'east-york', 'leaside', 'forest-hill', 'liberty-village', 'kensington-market', 'bloor-west-village', 'little-portugal']
  },
  mississauga: {
    lead: 'Mississauga is two cities in one: towers around City Centre, and wide suburban streets from Clarkson up to Lisgar. Tell us which one you live in and the quote starts from there.',
    homes: 'Detached houses lead at {detached}, yet townhouses ({town}) and semis ({semi}) together make up a quarter of the city. {tower} of homes are in taller buildings, where a board or manager normally orders outside work.',
    hoodsText: 'From the lakefront at Port Credit, Lakeview and Clarkson to the older village centre of Streetsville and the airport side at Malton.',
    season: 'The weather station is at Pearson airport, inside the city limits. It records {snow} cm of snow in a normal year and a July average of {jul}.',
    notes: [
      ['gutter-cleaning', 'Streets such as those in Lorne Park and Mineola have tall, mature trees. If yours does, plan one visit in spring and one after the last leaves drop.'],
      ['driveway-sealing', 'Is your drive asphalt? Measure the width in cars and count the cracks you can see, and the written price will need fewer changes.'],
      ['landscaping', 'Mowing is limited to daytime hours by the City, so weekly cuts are booked inside that window. Corner lots should mention the side boulevard too.'],
      ['snow-removal', 'City machines open part of the plow ridge at the end of many driveways, but the drive, the path and the steps stay with you. Condo and private roads get no such help.'],
      ['window-cleaning', 'Glass over a garage roof or a front entry needs its own plan. A photo of each side tells the crew which ladder to load.'],
      ['pressure-washing', 'Interlock paths, concrete porches and pool surrounds come clean in one go. For a townhouse, check that the complex allows hoses on shared pavement.']
    ],
    rules: [
      { title: 'Yard tools', text: 'Mississauga permits tools for home upkeep, such as mowers and grass trimmers, from 9 am to 7 pm, seven days a week.', source: 'City of Mississauga, noise', url: 'https://www.mississauga.ca/services-and-programs/home-and-yard/noise-and-lighting/report-excessive-noise/' },
      { title: 'End of the driveway', text: 'The City clears part of the windrow at house driveways once 5 cm or more has fallen. Condominiums, businesses and homes on private roads are not included.', source: 'City of Mississauga, snow clearing', url: 'https://www.mississauga.ca/services-and-programs/transportation-and-streets/roads-and-sidewalks/snow-clearing/' },
      { title: 'Where the snow goes', text: 'Shovelling onto the road breaks the Highway Obstruction by-law. Leave a metre clear around any fire hydrant in front of your home.', source: 'City of Mississauga, snow clearing', url: 'https://www.mississauga.ca/services-and-programs/transportation-and-streets/roads-and-sidewalks/snow-clearing/' }
    ],
    hoods: ['port-credit', 'streetsville', 'clarkson', 'lorne-park', 'mineola', 'lakeview', 'cooksville', 'erin-mills', 'erindale', 'meadowvale', 'churchill-meadows', 'lisgar', 'malton', 'applewood', 'rathwood', 'city-centre']
  },
  brampton: {
    lead: 'Brampton grew by {growth} between the last two censuses, and it is still a city of houses. The outside jobs that come with a house are big and practical: pavement, eavestroughs, siding and snow.',
    homes: 'Nearly four in five Brampton homes have their own front door on the street: {detached} detached, {semi} semi-detached and {town} townhouses. {own} of households own, so the person who asks for the quote is usually the person who decides.',
    hoodsText: 'Older streets around Northwood Park and Ridgehill, the planned blocks of Bramalea, and the newer family areas at Mount Pleasant and Springdale.',
    season: 'The published normals nearest to Brampton come from Georgetown, a colder site than the lakeshore. April averages {apr} there, so give outdoor washing a week or two longer to start.',
    notes: [
      ['snow-removal', 'The sidewalk deadline is a clock time, not a number of hours, so an evening storm means an early start. Ask for a winter-long arrangement if you leave for work before eight.'],
      ['driveway-sealing', 'A two-car drive takes about twice the sealer of a single, so give us the size. If the builder paved it recently, say when: fresh asphalt has to harden before its first coat.'],
      ['gutter-cleaning', 'New streets have young trees, but shingle grit still collects in the troughs. In Bramalea and the older core, leaves are the bigger job.'],
      ['pressure-washing', 'Vinyl siding, garage doors and front steps pick up road salt all winter. One wash after the thaw deals with it before the heat bakes it on.'],
      ['window-cleaning', 'Is there a tall foyer window over your front door? Point it out in your request, because it decides the ladder and the time on site.'],
      ['spring-cleanup', 'Snow piled beside a wide driveway leaves salt and gravel on the grass. Clearing it early gives the edge of the lawn a chance to recover.']
    ],
    rules: [
      { title: 'Sidewalks by 11 am', text: 'Owners and occupants clear the sidewalk by 11 am on the day after the snow stops.', source: 'City of Brampton, snow and ice removal', url: 'https://www.brampton.ca/EN/residents/By-Law-Enforcement/Pages/Snow-Ice-Removal.aspx' },
      { title: 'If it is left', text: 'After a complaint the City can order it done within eight hours. If nothing happens, it sends a contractor and adds the bill to the property taxes.', source: 'City of Brampton, snow and ice removal', url: 'https://www.brampton.ca/EN/residents/By-Law-Enforcement/Pages/Snow-Ice-Removal.aspx' },
      { title: 'City plows', text: 'Brampton aims to clear every road within 24 hours of the end of a snowfall, main roads first. It maintains only some of the sidewalks.', source: 'City of Brampton, resident guide to snow', url: 'https://www.brampton.ca/EN/residents/Roads-and-Traffic/Maintenance-Programs/Snow-Clearing-Operations/pages/resident-guide.aspx' }
    ],
    hoods: ['bramalea', 'bramalea-woods', 'mount-pleasant', 'springdale', 'castlemore', 'snelgrove', 'northwood-park', 'ridgehill', 'huttonville', 'churchville', 'springbrook', 'eldorado-park']
  },
  vaughan: {
    lead: 'Vaughan has the largest share of detached houses of any city on our list. Bigger roofs, longer eavestroughs and more stone underfoot: work that is easier to hand over than to do from a borrowed ladder.',
    homes: '{detached} of homes are detached and {own} of households own the place they live in. Apartments are a small slice of the total, most of them in taller buildings such as those rising at the Metropolitan Centre.',
    hoodsText: 'Vaughan is a set of villages that met: Woodbridge in the west, Maple in the middle, Kleinburg up the Humber valley, Concord and part of Thornhill to the east.',
    season: 'Expect real winter. The Richmond Hill station next door averages {snow} cm of snow a year, the most of any station we use, and January sits at {jan}.',
    notes: [
      ['gutter-cleaning', 'A large detached roof can have many separate troughs and downspouts, often at two heights. Count the downspouts from the ground and put the number in your request.'],
      ['pressure-washing', 'Stone patios, long walkways and front columns can all go on one quote. Weeds lift out with the wash, and the joints may want fresh sand afterwards.'],
      ['window-cleaning', 'Big houses mean big panes, and some need a pole or a second ladder. Choose outside only, or both faces, and list any skylights.'],
      ['landscaping', 'Large lots take longer to cut and edge, so visits are priced on area. Sketch the parts you want left alone, such as a vegetable bed or a ravine edge.'],
      ['snow-removal', 'The plow ridge at the curb is handled by a City machine that opens a car-width gap. Everything between that gap and your front door is the part we quote.'],
      ['leaf-cleanup', 'Lots that back on to the Humber or Don valleys collect leaves from trees that are not theirs. Two lighter visits beat one very heavy one.']
    ],
    rules: [
      { title: 'Quiet hours for tools', text: 'In residential areas, household tools, powered or not, are not to run between 9 pm and 7 am, or before 9 am on a Sunday. Snow removal is the exception.', source: 'City of Vaughan, Noise By-law 121-2021', url: 'https://www.vaughan.ca/sites/default/files/2023-03/121-2021%20(Consolidated).pdf' },
      { title: 'Plows and windrows', text: 'Plowing starts at 5 cm. The windrow service follows within four hours of the plow, and sidewalks are done within 48 hours of the storm.', source: 'City of Vaughan, City Hall Connects, winter 2025', url: 'https://vaughan.ca/sites/default/files/2025-01/2025Winter_CHC%20[FINAL-WEB].pdf' },
      { title: 'Your part', text: 'Residents are asked to clear the sidewalk along their property. Putting snow or ice on the road is illegal.', source: 'City of Vaughan, City Hall Connects, winter 2025', url: 'https://vaughan.ca/sites/default/files/2025-01/2025Winter_CHC%20[FINAL-WEB].pdf' }
    ],
    hoods: ['woodbridge', 'maple', 'kleinburg', 'concord', 'thornhill', 'thornhill-woods', 'vellore', 'patterson', 'carrville', 'teston', 'beverley-glen', 'elder-mills', 'vaughan-metropolitan-centre']
  },
  markham: {
    lead: 'Heritage main streets in Unionville and Markham Village, and rows of newer houses in Cornell and Wismer. Old wood and new vinyl want very different care, so tell us the age of the house first.',
    homes: 'Just over half of the housing is detached ({detached}). Townhouses are {town}, a style you see a lot in Cornell with garages on a rear lane, and only {lowrise} of homes are in low apartment blocks.',
    hoodsText: 'Two historic villages sit inside the modern city, with later neighbourhoods around them out to Box Grove and Cedar Grove on the Rouge side.',
    season: 'Buttonville airport kept the records used here: {precip} mm of rain and melted snow in a year, {snow} cm of it measured as snow, and {oct} on average in October.',
    notes: [
      ['pressure-washing', 'Painted wood, soft old brick and cedar shingles need low pressure and a gentler wash. If your house is in a heritage district, check with the City before any change of finish.'],
      ['window-cleaning', 'Divided panes in older houses take longer than one wide sheet of glass. Say how many windows have grilles, and if any storms must come off.'],
      ['gutter-cleaning', 'A narrow side yard leaves little room for a ladder. Move bins and hoses out of the gap the night before.'],
      ['snow-removal', 'Most driveways here do not get the plow ridge cleared by the City. Rear lanes are left out of that service completely, which matters if your garage is on one.'],
      ['driveway-sealing', 'A single-car pad behind a townhouse is a small job. Neighbours on the same lane often book together, and each still gets a separate written price.'],
      ['landscaping', 'Small front gardens show every weed. A short visit on a regular rhythm suits them better than one long day in June.']
    ],
    rules: [
      { title: 'Loud work', text: 'Markham does not permit loud noise after 7 pm, or at any time on Sundays and statutory holidays. Construction on a Saturday runs from 9 am to 5 pm.', source: 'City of Markham, noise', url: 'https://www.markham.ca/about-city-markham/city-hall/bylaw/noise' },
      { title: 'Windrow help', text: 'Only households where everyone is 60 or over, or medically unable to shovel, can qualify. One car width is opened within four hours of the plow.', source: 'City of Markham, winter road services', url: 'https://www.markham.ca/neighbourhood-services/roads-sidewalks/winter-road-services' },
      { title: 'City sidewalks', text: 'Sidewalks are plowed within 24 hours once 5 cm has built up. Keep shovelled snow on your own lot, not on the street or next door.', source: 'City of Markham, winter road services', url: 'https://www.markham.ca/neighbourhood-services/roads-sidewalks/winter-road-services' }
    ],
    hoods: ['unionville', 'markham-village', 'cornell', 'wismer-commons', 'berczy-village', 'greensborough', 'box-grove', 'angus-glen', 'cachet', 'cathedraltown', 'buttonville', 'mount-joy', 'armadale', 'german-mills', 'victoria-square', 'cedar-grove']
  },
  'richmond-hill': {
    lead: 'Richmond Hill climbs from Highway 7 to the Oak Ridges Moraine, and winter bites harder at the top. We plan outside work around that: seal and wash in the warm months, sort out snow before it lands.',
    homes: 'The mix is {detached} detached houses, {town} townhouses and {tower} apartments in taller blocks. With a median age of {age}, the oldest on this list, many owners would rather not be up a ladder at all.',
    hoodsText: 'Richvale and Beverley Acres sit in the south and centre, Elgin Mills and Jefferson further up Yonge Street, and Oak Ridges and Lake Wilcox at the northern end.',
    season: 'The city has its own weather station. It shows {jan} in January, {jul} in July and {snow} cm of snow over an average year.',
    notes: [
      ['snow-removal', 'The City aims to open the end of most residential driveways within 13 hours, which is no use if you leave at six. We quote the drive, the walk and the steps as one job.'],
      ['gutter-cleaning', 'November averages {nov} here, so nights already freeze. Book the fall clean for the weeks between bare trees and the first hard frost, and mention any corner where ice built up last year.'],
      ['leaf-cleanup', 'A lot beside a ravine or near Lake Wilcox catches leaves from all sides. A second pass in November picks up what the oaks hold on to.'],
      ['window-cleaning', 'Condo owners along Yonge Street should ask their board which panes it already covers. House owners: count the floors, including a walk-out basement.'],
      ['driveway-sealing', 'Sloped drives shed water toward the garage or the road. Show us where puddles form, since cracks there should be filled before any sealer goes down.'],
      ['pressure-washing', 'North-facing walls and shaded decks grow green film first. A photo of the worst patch helps us choose the right wash for it.']
    ],
    rules: [
      { title: 'Leaf blowers and mowers', text: 'Lawn equipment must not be heard in a residential zone from 9 pm to 7 am, or until 9 am on Saturday and Sunday.', source: 'City of Richmond Hill, By-law 43-20 (noise)', url: 'https://www.richmondhill.ca/en/shared-content/resources/documents/Community-Standards-By-laws/1055---Noise.pdf' },
      { title: 'Driveway windrows', text: 'More than 50,000 driveways are served, starting two hours after the plows set out. Homes on York Region roads do not get it.', source: 'City of Richmond Hill, winter maintenance questions', url: 'https://www.richmondhill.ca/en/living-here/winter-maintenance-frequently-asked-questions.aspx' },
      { title: 'Street parking', text: 'When 5 cm or more is forecast the City declares a Winter Event, and nobody may park on the street until crews finish.', source: 'City of Richmond Hill, winter maintenance questions', url: 'https://www.richmondhill.ca/en/living-here/winter-maintenance-frequently-asked-questions.aspx' }
    ],
    hoods: ['oak-ridges', 'wilcox-lake', 'jefferson', 'elgin-mills', 'richvale', 'beverley-acres', 'headford', 'temperanceville', 'yongehurst']
  },
  oakville: {
    lead: 'From the harbour at Bronte to the new streets north of Dundas, Oakville has gardens at both ends. Our quotes list each task on its own line, so you can keep the parts you enjoy doing.',
    homes: 'Houses set the tone: {detached} detached, and at {town} the highest share of townhouses on our list. The town added {growth} more people in five years, so there are plenty of first gardens and new driveways too.',
    hoodsText: 'Bronte and Sunningdale lie toward the lake. Palermo and Glenorchy are up on the north side, where many of the newer homes are.',
    season: 'Lake Ontario takes the edge off the cold near the shore. The closest published station is Pearson airport, where April averages {apr} and September {sep}.',
    notes: [
      ['landscaping', 'Hedges, beds and lawn edges need different tools and different weeks. Send photos of each and tell us how you like the hedge shaped.'],
      ['window-cleaning', 'Homes near the water get spray and wind-blown grit on the lake side first. You can ask for that face more often than the rest.'],
      ['snow-removal', 'The Town leaves the plow ridge to you unless you joined its paid program. If you did not, ask for the driveway mouth to be part of our visit.'],
      ['gutter-cleaning', 'Mature maples and oaks drop their leaves over several weeks. Late November is often the time to clear the last of them.'],
      ['pressure-washing', 'Flagstone, limestone and composite decks each have their own limit. Name the material if you know it, or include a close-up.'],
      ['driveway-sealing', 'Asphalt is sealed; interlock is washed and re-sanded instead. If your drive has a stone border, we price the two parts separately.']
    ],
    rules: [
      { title: 'Hours for yard machines', text: 'Yard maintenance tools may not run between 9 pm and 7 am. Clearing snow is allowed at any hour.', source: 'Town of Oakville, noise and nuisance', url: 'https://www.oakville.ca/town-hall/by-laws-enforcement/municipal-enforcement-services/noise-and-nuisance-concerns/' },
      { title: 'After the plow', text: 'Regular plowing does not include the ridge left across your driveway. The Town sells a separate windrow program for the winter.', source: 'Town of Oakville, snow clearing', url: 'https://www.oakville.ca/transportation-roads/roads-sidewalks/snow-clearing/' },
      { title: 'Overnight parking', text: 'From November 15 to April 15, no car may stay on a town street between 2 and 6 am without a permit. Move it before a crew or a plow comes.', source: 'Town of Oakville, snow clearing', url: 'https://www.oakville.ca/transportation-roads/roads-sidewalks/snow-clearing/' }
    ],
    hoods: ['bronte', 'palermo', 'glenorchy', 'sunningdale', 'castle-green', 'holton-heights', 'ennisclare-park', 'charnwood', 'clearview', 'trafalgar']
  },
  etobicoke: {
    lead: 'Post-war bungalows, Kingsway stone, lakefront condos at Humber Bay: Etobicoke changes every few blocks. Give us the street and the type of building and we will ask the right questions.',
    homes: 'The census counts homes for Toronto as a whole, so there is no separate figure for Etobicoke. What it does publish is people: Islington is the largest neighbourhood shown here, and Mimico, on the lake, comes next.',
    hoodsText: 'New Toronto, Mimico and Long Branch line the shore. The Kingsway and Princess-Rosethorn are leafy and residential, and Rexdale fills the north near the airport.',
    season: 'Pearson airport sits on the north-west border, so its records fit: a January average of {jan}, {jul} at the height of summer, and {snow} cm of snow in a typical season.',
    notes: [
      ['gutter-cleaning', 'A bungalow keeps the eaves within easy reach, but older, narrow troughs block fast. Big trees nearby call for a late fall visit.'],
      ['driveway-sealing', 'Is the drive a long one down the side of the house? Tell us if it runs past the wall to a back garage.'],
      ['window-cleaning', 'Lakefront towers have rules about balcony work, so get the building manager to confirm before you book. For a bungalow, one short visit usually covers every pane.'],
      ['pressure-washing', 'Shops on Lake Shore Boulevard and the Queensway can have the front washed before opening. Homeowners more often ask for patios and concrete steps.'],
      ['snow-removal', 'A corner bungalow has twice the sidewalk. Count both sides when you ask for a price, and tell us where the salt can go if you have a dog.'],
      ['junk-removal', 'Finished basements hold decades of things. List the heavy pieces and the number of steps up to the door.']
    ],
    rules: [
      { title: 'Light snowfalls', text: 'Etobicoke follows City of Toronto rules. Under 2 cm, the sidewalk next to your home is your job and you have 12 hours. The City takes over from 2 cm.', ...T_SNOW },
      { title: 'Keep it on your land', text: 'Do not push snow from the drive onto a road, a sidewalk or a bike lane. Not clearing your property can cost $500 plus a surcharge.', ...T_SNOW },
      { title: 'Morning starts', text: 'Power yard equipment can begin at 8 am from Monday to Friday and at 9 am on weekends. It has to finish by 7 pm.', ...T_NOISE }
    ],
    hoods: ['islington-city-centre-west', 'mimico', 'west-humber-clairville', 'mount-olive-silverstone-jamestown', 'stonegate-queensway', 'willowridge-martingrove-richview', 'kingsview-village-the-westway', 'eringate-centennial-west-deane', 'edenbridge-humber-valley', 'alderwood', 'new-toronto', 'princess-rosethorn', 'markland-wood', 'rexdale-kipling', 'long-branch', 'kingsway-south']
  },
  scarborough: {
    lead: 'Scarborough runs from the Bluffs to Steeles Avenue and out to the Rouge. It is a place of driveways, carports, backyards and strip plazas, which is most of what an exterior crew does.',
    homes: 'Home types are reported for the whole of Toronto only, so here is how people are spread instead. Woburn, Rouge, L\'Amoreaux and Malvern each have more than 40,000 residents, as many as some Ontario towns.',
    hoodsText: 'Cliffcrest, Guildwood and Birchcliffe follow the top of the Bluffs. Agincourt, Milliken and Steeles are in the north-west, with Highland Creek and Rouge at the eastern edge.',
    season: 'No published station stands in Scarborough. The nearest, Buttonville airport in Markham, gives {snow} cm of snow a year and {apr} for April. Streets by the lake tend to be a touch milder.',
    notes: [
      ['driveway-sealing', 'A wide drive with a carport pad counts as two areas. Oil spots need treating first, so mention any car that leaks.'],
      ['pressure-washing', 'Aluminum siding, carport floors and front railings freshen up well. Plaza owners can add walkways and the area around the bins to the same quote.'],
      ['snow-removal', 'A wide lot means a lot of sidewalk, so tell us the frontage. Plaza and mosque, church or temple lots need a plan for early mornings and event days.'],
      ['gutter-cleaning', 'Near the Bluffs and Highland Creek, water should be led well away from the slope. Ask the crew to look at where each downspout ends.'],
      ['landscaping', 'A deep backyard changes the job. Tell us the gate width, because it decides whether a ride-on or a push mower comes.'],
      ['leaf-cleanup', 'Ravine lots in Guildwood and the Rouge fill up quickly in October. We need to know if leaves may stay in the wooded part.']
    ],
    rules: [
      { title: 'Snow on private ground', text: 'Toronto rules apply in Scarborough: parking pads, ramps, stairs and landings have to be free of snow and ice one day after it stops falling.', ...T_SNOW },
      { title: 'Sidewalk duty', text: 'You look after the public sidewalk in front when the total is below 2 cm, and must do it within half a day. Deeper snow is for City plows.', ...T_SNOW },
      { title: 'Evening cut-off', text: 'No mowers or blowers after 7 pm any day of the week. Machines used to clear snow or ice are exempt from the noise limits.', ...T_NOISE }
    ],
    hoods: ['woburn', 'rouge', 'l-amoreaux', 'malvern', 'bendale', 'agincourt-north', 'wexford-maryvale', 'west-hill', 'clairlea-birchmount', 'milliken', 'dorset-park', 'steeles', 'birchcliffe-cliffside', 'cliffcrest', 'highland-creek', 'guildwood']
  },
  'north-york': {
    lead: 'Condo towers line Yonge Street, and a block behind them are quiet roads of houses, many of them rebuilt. North York needs both kinds of quote, sometimes on the same corner.',
    homes: 'Statistics Canada does not split Toronto housing by former borough. By people, Willowdale East is far ahead of the other neighbourhoods below, thanks to its towers, and Downsview and Parkwoods-Donalda follow.',
    hoodsText: 'Willowdale, Lansing and Newtonbrook share the Yonge corridor. Don Mills and Flemingdon Park are to the east, Downsview and Black Creek to the west.',
    season: 'Buttonville, just past the north-east corner, is the nearest station with full records. Its coldest month averages {jan} and its warmest {jul}, with {snow} cm of snow each year.',
    notes: [
      ['window-cleaning', 'A rebuilt house may have two-storey glass at the front and rear, while an older side-split is quicker. The year it was built is a useful clue.'],
      ['pressure-washing', 'Precast stone, stucco and interlock each need their own setting. Stucco gets a soft wash only, never a hard jet.'],
      ['gutter-cleaning', 'In Hogg\'s Hollow and on ravine streets, trees hang over the roofs. Two fall visits a few weeks apart keep downspouts open there.'],
      ['snow-removal', 'If you look after a duplex or a small plaza, put all the addresses on one request. Heated driveways still need the steps and sidewalk done.'],
      ['spring-cleanup', 'Boulevard grass along busy roads takes the worst of the salt. We rake it, sweep the grit and leave the beds edged for planting.'],
      ['junk-removal', 'Renovations here leave a lot behind. Separate drywall, wood and metal if you can, and reserve the service elevator in a tower.']
    ],
    rules: [
      { title: 'When you must shovel', text: 'North York is part of the City of Toronto. A dusting below 2 cm on the sidewalk falls to the property owner, 12 hours at most after the last flake.', ...T_SNOW },
      { title: 'Steps and parking', text: 'The limit for your own steps, ramps and parking spaces is 24 hours. A fine of $500 plus a surcharge is possible.', ...T_SNOW },
      { title: 'Weekend quiet', text: 'On Saturdays, Sundays and holidays, power devices wait until 9 am. During the week the start is 8 am, and 7 pm is the end every day.', ...T_NOISE }
    ],
    hoods: ['willowdale-east', 'downsview-roding-cfb', 'parkwoods-donalda', 'glenfield-jane-heights', 'banbury-don-mills', 'york-university-heights', 'don-valley-village', 'westminster-branson', 'newtonbrook-west', 'bedford-park-nortown', 'flemingdon-park', 'bayview-village', 'st-andrew-windfields', 'willowdale-west', 'lansing-westgate', 'hillcrest-village']
  }
};
