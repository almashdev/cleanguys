export interface Location {
  slug: string
  city: string
  metaTitle: string
  metaDescription: string
  intro: string
}

export const locations: Location[] = [
  {
    slug: "toronto",
    city: "Toronto",
    metaTitle: "Exterior Property Services in Toronto | CleanGuys",
    metaDescription:
      "Professional exterior property services in Toronto. Window cleaning, gutter cleaning, pressure washing, and more. Serving Toronto since 2018. Free estimates.",
    intro:
      "CleanGuys has been proudly serving Toronto homeowners and businesses since 2018. From downtown condos to suburban homes, we deliver professional exterior property services across every neighbourhood in the city.",
  },
  {
    slug: "mississauga",
    city: "Mississauga",
    metaTitle: "Exterior Property Services in Mississauga | CleanGuys",
    metaDescription:
      "Professional exterior property services in Mississauga. Window cleaning, pressure washing, gutter cleaning, and more. Free estimates available.",
    intro:
      "CleanGuys provides reliable exterior property services throughout Mississauga. From Port Credit to Streetsville, we keep homes and businesses looking their best with professional cleaning and maintenance.",
  },
  {
    slug: "brampton",
    city: "Brampton",
    metaTitle: "Exterior Property Services in Brampton | CleanGuys",
    metaDescription:
      "Professional exterior property services in Brampton. Window cleaning, gutter cleaning, pressure washing, landscaping, and snow removal. Free estimates.",
    intro:
      "CleanGuys serves the growing community of Brampton with comprehensive exterior property services. Whether you need window cleaning, pressure washing, or snow removal, we're here to help.",
  },
  {
    slug: "vaughan",
    city: "Vaughan",
    metaTitle: "Exterior Property Services in Vaughan | CleanGuys",
    metaDescription:
      "Professional exterior property services in Vaughan. Window cleaning, pressure washing, gutter cleaning, and more. Serving Vaughan and surrounding areas.",
    intro:
      "From Woodbridge to Maple, CleanGuys delivers professional exterior property services throughout Vaughan. Our team knows the area and provides reliable service you can count on.",
  },
  {
    slug: "markham",
    city: "Markham",
    metaTitle: "Exterior Property Services in Markham | CleanGuys",
    metaDescription:
      "Professional exterior property services in Markham. Window cleaning, gutter cleaning, pressure washing, landscaping, and snow removal. Free estimates.",
    intro:
      "CleanGuys proudly serves Markham with top-quality exterior property services. From historic Unionville to new developments, we keep properties looking pristine year-round.",
  },
  {
    slug: "richmond-hill",
    city: "Richmond Hill",
    metaTitle: "Exterior Property Services in Richmond Hill | CleanGuys",
    metaDescription:
      "Professional exterior property services in Richmond Hill. Window cleaning, pressure washing, gutter cleaning, and more. Get your free estimate today.",
    intro:
      "CleanGuys provides comprehensive exterior property services to Richmond Hill residents and businesses. Our experienced team delivers professional results on every job.",
  },
  {
    slug: "oakville",
    city: "Oakville",
    metaTitle: "Exterior Property Services in Oakville | CleanGuys",
    metaDescription:
      "Professional exterior property services in Oakville. Window cleaning, gutter cleaning, pressure washing, driveway sealing, and more. Free estimates.",
    intro:
      "CleanGuys serves Oakville with premium exterior property services. From lakefront properties to established neighbourhoods, we maintain the high standards Oakville residents expect.",
  },
  {
    slug: "etobicoke",
    city: "Etobicoke",
    metaTitle: "Exterior Property Services in Etobicoke | CleanGuys",
    metaDescription:
      "Professional exterior property services in Etobicoke. Window cleaning, pressure washing, gutter cleaning, landscaping, and snow removal. Free estimates.",
    intro:
      "CleanGuys delivers reliable exterior property services throughout Etobicoke. From the Kingsway to Long Branch, we keep homes and businesses looking their best.",
  },
  {
    slug: "scarborough",
    city: "Scarborough",
    metaTitle: "Exterior Property Services in Scarborough | CleanGuys",
    metaDescription:
      "Professional exterior property services in Scarborough. Window cleaning, gutter cleaning, pressure washing, and more. Serving Scarborough since 2018.",
    intro:
      "CleanGuys proudly serves Scarborough with professional exterior property services. Our team provides reliable, high-quality service to homes and businesses across the area.",
  },
  {
    slug: "north-york",
    city: "North York",
    metaTitle: "Exterior Property Services in North York | CleanGuys",
    metaDescription:
      "Professional exterior property services in North York. Window cleaning, pressure washing, gutter cleaning, and more. Get your free estimate today.",
    intro:
      "From Willowdale to Don Mills, CleanGuys delivers exceptional exterior property services throughout North York. Trust our experienced team to keep your property looking great.",
  },
]

export function getLocationBySlug(slug: string): Location | undefined {
  return locations.find((location) => location.slug === slug)
}
