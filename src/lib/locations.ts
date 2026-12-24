export interface Location {
  slug: string
  city: string
  metaTitle: string
  metaDescription: string
}

export const locations: Location[] = [
  {
    slug: "toronto",
    city: "Toronto",
    metaTitle: "Exterior Property Services in Toronto | CleanGuys",
    metaDescription:
      "Exterior services in Toronto for houses, low-rise buildings and storefronts: windows, gutters, snow and more, with the city rules and best months to book.",
  },
  {
    slug: "mississauga",
    city: "Mississauga",
    metaTitle: "Exterior Property Services in Mississauga | CleanGuys",
    metaDescription:
      "Exterior services in Mississauga, from Port Credit to Malton: window and gutter cleaning, pressure washing and snow, with local by-law hours and best months.",
  },
  {
    slug: "brampton",
    city: "Brampton",
    metaTitle: "Exterior Property Services in Brampton | CleanGuys",
    metaDescription:
      "Exterior services in Brampton: driveways, gutters, siding, windows and snow for a city of houses, with the 11 am sidewalk rule and the best months to book.",
  },
  {
    slug: "vaughan",
    city: "Vaughan",
    metaTitle: "Exterior Property Services in Vaughan | CleanGuys",
    metaDescription:
      "Exterior services in Vaughan for Woodbridge, Maple, Kleinburg and Concord: gutters, interlock, windows and snow, with the tool hours and best months.",
  },
  {
    slug: "markham",
    city: "Markham",
    metaTitle: "Exterior Property Services in Markham | CleanGuys",
    metaDescription:
      "Exterior services in Markham, from Unionville to Cornell: careful washing for older homes, gutters, windows and snow, plus the noise rule and best months.",
  },
  {
    slug: "richmond-hill",
    city: "Richmond Hill",
    metaTitle: "Exterior Property Services in Richmond Hill | CleanGuys",
    metaDescription:
      "Exterior services in Richmond Hill, from Richvale to Oak Ridges: snow, gutters, windows and driveways, with leaf blower hours and the best months to book.",
  },
  {
    slug: "oakville",
    city: "Oakville",
    metaTitle: "Exterior Property Services in Oakville | CleanGuys",
    metaDescription:
      "Exterior services in Oakville, from Bronte to Glenorchy: gardens, windows, gutters and driveway snow, with the town rules and best months to book.",
  },
  {
    slug: "etobicoke",
    city: "Etobicoke",
    metaTitle: "Exterior Property Services in Etobicoke | CleanGuys",
    metaDescription:
      "Exterior services in Etobicoke, from Long Branch to Rexdale: gutters, windows, driveways and snow, with the neighbourhoods we cover and Toronto rules.",
  },
  {
    slug: "scarborough",
    city: "Scarborough",
    metaTitle: "Exterior Property Services in Scarborough | CleanGuys",
    metaDescription:
      "Exterior services in Scarborough, from the Bluffs to Malvern: driveways, gutters, siding and snow, with neighbourhood figures and Toronto by-law hours.",
  },
  {
    slug: "north-york",
    city: "North York",
    metaTitle: "Exterior Property Services in North York | CleanGuys",
    metaDescription:
      "Exterior services in North York, from Willowdale to Don Mills: windows, gutters, stone and snow, with neighbourhood figures and City of Toronto rules.",
  },
]

export function getLocationBySlug(slug: string): Location | undefined {
  return locations.find((location) => location.slug === slug)
}
