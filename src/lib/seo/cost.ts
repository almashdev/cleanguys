// What changes the price of each service, and the choices people weigh before they ask (almash REQ-012). The words follow
// what the quote form asks and what the crews do. No figure is written here: a price comes from the catalogue or a real quote.
export interface CostFacts { factors: ReadonlyArray<readonly [what: string, why: string]>; tip: string }
export const COST: Record<string, CostFacts> = {
  'window-cleaning': { factors: [['Storeys', 'Higher glass needs longer ladders or poles.'], ['Number of windows', 'Large panes and many small ones both add time.'], ['Inside, outside or both', 'Both sides take about twice the work of one.'], ['Hard water marks', 'Old mineral marks need a separate treatment.']], tip: 'Count the windows on each floor and add a photo of each side.' },
  'gutter-cleaning': { factors: [['Storeys', 'A higher roof edge needs longer ladders and more care.'], ['Length of the eavestrough', 'More metres mean more time.'], ['How full it is', 'Packed leaves and plants take longer than a light layer.'], ['Blocked downspouts', 'A blocked pipe has to be cleared before it can be flushed.']], tip: 'Tell us when it was last cleaned and whether water runs over the edge.' },
  'pressure-washing': { factors: [['Area', 'A driveway, a deck and a whole house wall are different jobs.'], ['Surface', 'Wood and siding need low pressure, concrete can take more.'], ['Stains', 'Oil, moss and old paint need treatment first.'], ['Water', 'We need an outdoor tap close to the work.']], tip: 'Give a rough size in feet and a photo of the worst spot.' },
  'driveway-sealing': { factors: [['Size', 'A longer or wider drive takes more sealer. Say how many cars it holds.'], ['Cracks', 'Cracks are filled before the sealer goes on.'], ['Oil and weeds', 'Both have to be cleaned off or the coat will not hold.'], ['Edges', 'Walks, curbs and garage doors are edged by hand.']], tip: 'Measure the length and width, and photograph the cracks.' },
  landscaping: { factors: [['Size of the yard', 'Front only, or front and back.'], ['How often', 'A lawn cut every week is quicker to do than one left for a month.'], ['Hedges and beds', 'Trimming and weeding add time to a mowing visit.'], ['Condition', 'A lawn that was left to grow needs a longer first visit.']], tip: 'Say which visits you want: mowing only, or beds and hedges too.' },
  'snow-removal': { factors: [['Size', 'The driveway, the walks and the steps are counted.'], ['Per visit or the season', 'A season price spreads the cost over the winter.'], ['Salt', 'Say whether you want salt or ice melt after each visit.'], ['Room for the snow', 'With nowhere to pile it, the work takes longer.']], tip: 'Ask before the first storm, so the crew knows the property.' },
  'junk-removal': { factors: [['How much', 'The space it fills in the truck counts most.'], ['Weight', 'Soil, tile and concrete weigh far more than furniture.'], ['Stairs and distance', 'A top floor or a long walk to the truck adds time.'], ['Special items', 'Fridges, tires and paint have their own disposal rules.']], tip: 'List the large items and add one photo of the pile.' },
  'leaf-cleanup': { factors: [['Size of the yard', 'Front, back and the side paths.'], ['Trees', 'Several large trees often mean two visits.'], ['Where the leaves go', 'Bagged at the curb is less work than taken away.'], ['Beds and hedges', 'Leaves in beds are cleared by hand.']], tip: 'Book gutter cleaning for the same day if the trees hang over the roof.' },
  'spring-cleanup': { factors: [['Size of the yard', 'Front, back and the side paths.'], ['Winter debris', 'Branches, old leaves and salt all add time.'], ['Beds', 'Cutting back and edging are done by hand.'], ['Waste', 'Say whether it goes to the curb or away with us.']], tip: 'Send a photo once the snow is gone.' }
};
/** Two ways to do one job, side by side, on the page of the service that does it. */
export const CHOICES: Record<string, { heading: string; answer: string; head: [string, string, string]; rows: Array<[string, string, string]> }> = {
  'pressure-washing': {
    heading: 'Soft wash or pressure wash?', answer: 'Soft washing lets a cleaning solution do the work at low pressure. Pressure washing uses the force of the water. The surface decides, and the crew sets the pressure for it.',
    head: ['Question', 'Soft wash', 'Pressure wash'],
    rows: [['Best for', 'Siding, painted wood, stucco', 'Concrete, stone, brick paving'], ['What cleans', 'Solution and a gentle rinse', 'Water at high pressure'], ['Good at', 'Algae, mildew and dust', 'Ground-in dirt, moss and tire marks'], ['Take care with', 'Plants near the wall: rinse them well', 'Soft wood, old mortar and window seals']]
  },
  'junk-removal': {
    heading: 'Junk removal or a bin rental?', answer: 'A bin suits a project that fills up over days. Junk removal suits things that are ready to go now, when you would rather not do the lifting.',
    head: ['Question', 'Junk removal', 'Bin rental'],
    rows: [['Who loads', 'The crew', 'You'], ['Time on your property', 'One visit', 'Usually several days'], ['Space needed', 'Room for the truck during the visit', 'A place for the bin the whole time'], ['Fits best', 'Furniture, appliances, a clear-out', 'A long renovation or a roof']]
  }
};
