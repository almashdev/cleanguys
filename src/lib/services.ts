import {
  Droplets,
  Home,
  Sparkles,
  CircleDot,
  TreePine,
  Snowflake,
  Trash2,
  Leaf,
  Sprout,
  type LucideIcon,
} from "lucide-react"

export interface Service {
  slug: string
  name: string
  shortName: string
  description: string
  icon: LucideIcon
  metaTitle: string
  metaDescription: string
  heroImage: string
  fullDescription: string[]
  includes: string[]
  forWho: "Residential" | "Commercial" | "Both"
}

export const services: Service[] = [
  {
    slug: "window-cleaning",
    name: "Window Cleaning",
    shortName: "Windows",
    description:
      "Professional exterior and interior window cleaning for residential and commercial properties. Crystal-clear results, streak-free finish.",
    icon: Sparkles,
    metaTitle: "Window Cleaning in Toronto and the GTA | CleanGuys",
    metaDescription:
      "Professional window cleaning in Toronto and the Greater Toronto Area. Crystal-clear, streak-free results for homes and businesses. Get a free estimate today.",
    heroImage: "/images/window-cleaning.jpg",
    fullDescription: [
      "CleanGuys delivers professional window cleaning services throughout Toronto and the Greater Toronto Area. Our experienced team uses industry-leading techniques and eco-friendly solutions to achieve crystal-clear, streak-free results on every job.",
      "Whether you have a single-story home or a multi-level commercial building, we have the equipment and expertise to handle it safely and efficiently. We clean both interior and exterior windows, leaving your property looking its absolute best.",
      "Regular window cleaning not only improves your property's appearance but also extends the life of your windows by removing corrosive contaminants. Trust CleanGuys to keep your view clear year-round.",
    ],
    includes: [
      "Exterior and interior window cleaning",
      "Screen cleaning and inspection",
      "Window frame and sill wipe-down",
      "Hard water stain removal",
      "Post-construction window cleaning",
    ],
    forWho: "Both",
  },
  {
    slug: "gutter-cleaning",
    name: "Gutter Cleaning",
    shortName: "Gutters",
    description:
      "Remove debris and buildup to protect your home from water damage. We clean eavestroughs and flush all downspouts.",
    icon: Home,
    metaTitle: "Gutter Cleaning in Toronto and the GTA | CleanGuys",
    metaDescription:
      "Professional gutter and eavestrough cleaning in Toronto and the GTA. Prevent water damage with regular gutter maintenance. Free estimates available.",
    heroImage: "/images/gutter-cleaning.jpg",
    fullDescription: [
      "Clogged gutters can cause serious damage to your home, from foundation issues to roof leaks and basement flooding. CleanGuys provides thorough gutter cleaning services to protect your property from water damage.",
      "Our team removes all leaves, debris, and buildup from your eavestroughs and ensures all downspouts are flowing freely. We inspect your gutter system during every visit and alert you to any potential issues before they become costly repairs.",
      "We recommend gutter cleaning at least twice per year, in late spring and late fall, to keep your system working properly. CleanGuys makes it easy with reliable scheduling and professional results every time.",
    ],
    includes: [
      "Complete eavestrough debris removal",
      "Downspout flushing and clearing",
      "Gutter system inspection",
      "Minor repairs and resealing",
      "Ground cleanup of all debris",
    ],
    forWho: "Both",
  },
  {
    slug: "pressure-washing",
    name: "Pressure Washing",
    shortName: "Pressure Wash",
    description:
      "Restore driveways, siding, patios, walkways, and decks. High-powered cleaning that makes surfaces look new.",
    icon: Droplets,
    metaTitle: "Pressure Washing in Toronto and the GTA | CleanGuys",
    metaDescription:
      "Professional pressure washing services in Toronto and the GTA. Restore driveways, patios, siding, and decks. Get your free estimate today.",
    heroImage: "/images/pressure-washing.jpg",
    fullDescription: [
      "Over time, dirt, grime, mold, and mildew build up on your exterior surfaces, making your property look aged and neglected. CleanGuys pressure washing services restore your driveways, patios, walkways, siding, and decks to like-new condition.",
      "We use commercial-grade pressure washing equipment with adjustable pressure settings to safely clean any surface without causing damage. Our technicians are trained to select the right pressure and technique for each material, from delicate wood decks to tough concrete driveways.",
      "A clean exterior dramatically improves your property's curb appeal and can even increase its value. Whether you're preparing to sell or just want to enjoy a cleaner home, CleanGuys delivers outstanding results.",
    ],
    includes: [
      "Driveway and walkway cleaning",
      "Patio and deck restoration",
      "Siding and exterior wall cleaning",
      "Fence cleaning",
      "Pre-treatment for tough stains",
    ],
    forWho: "Both",
  },
  {
    slug: "driveway-sealing",
    name: "Driveway Sealing",
    shortName: "Sealing",
    description:
      "Protect and extend the life of your asphalt with professional sealcoating. Prevents cracking and weather damage.",
    icon: CircleDot,
    metaTitle: "Driveway Sealing in Toronto and the GTA | CleanGuys",
    metaDescription:
      "Professional asphalt driveway sealing and sealcoating in Toronto and the GTA. Protect your driveway from cracks and weather damage. Free estimates.",
    heroImage: "/images/driveway-sealing.jpg",
    fullDescription: [
      "Your asphalt driveway is constantly exposed to harsh Canadian weather, UV rays, and daily traffic. Without proper protection, it will crack, fade, and deteriorate prematurely. CleanGuys driveway sealing services extend the life of your asphalt and keep it looking great.",
      "Our professional sealcoating process starts with thorough cleaning and crack repair, followed by application of premium-grade sealer. This protective layer shields your driveway from water penetration, freeze-thaw damage, oil stains, and UV degradation.",
      "We recommend sealing your driveway every 2-3 years for optimal protection. CleanGuys uses only commercial-grade sealers and proper application techniques to ensure long-lasting results that protect your investment.",
    ],
    includes: [
      "Surface cleaning and preparation",
      "Crack filling and repair",
      "Premium sealcoat application",
      "Edge detailing",
      "24-48 hour cure time guidance",
    ],
    forWho: "Residential",
  },
  {
    slug: "landscaping",
    name: "Landscaping",
    shortName: "Landscaping",
    description:
      "Seasonal lawn care and property maintenance to keep your exterior looking its best year-round.",
    icon: TreePine,
    metaTitle: "Landscaping Services in Toronto and the GTA | CleanGuys",
    metaDescription:
      "Professional landscaping and lawn care services in Toronto and the GTA. Seasonal maintenance to keep your property looking great. Get a free estimate.",
    heroImage: "/images/landscaping.jpg",
    fullDescription: [
      "A well-maintained landscape enhances your property's appearance and value. CleanGuys provides comprehensive landscaping services to keep your outdoor spaces looking their best throughout the year.",
      "Our landscaping services include regular lawn mowing, edging, and trimming, as well as seasonal cleanup, mulching, and garden bed maintenance. We work with you to create a maintenance schedule that fits your needs and budget.",
      "Whether you need weekly lawn care or occasional property cleanups, CleanGuys delivers reliable, professional service. We treat every property as if it were our own, with attention to detail that shows.",
    ],
    includes: [
      "Lawn mowing and edging",
      "Hedge and shrub trimming",
      "Spring and fall cleanup",
      "Mulching and garden bed maintenance",
      "Leaf removal",
    ],
    forWho: "Both",
  },
  {
    slug: "snow-removal",
    name: "Snow Removal",
    shortName: "Snow",
    description:
      "Reliable winter snow clearing and salting for driveways, walkways, and commercial properties.",
    icon: Snowflake,
    metaTitle: "Snow Removal in Toronto and the GTA | CleanGuys",
    metaDescription:
      "Reliable snow removal and salting services in Toronto and the GTA. Keep your property safe and accessible all winter. Get a free estimate.",
    heroImage: "/images/snow-removal.jpg",
    fullDescription: [
      "Canadian winters demand reliable snow removal to keep your property safe and accessible. CleanGuys provides dependable snow clearing and salting services for residential and commercial properties throughout the Greater Toronto Area.",
      "Our snow removal team responds quickly after snowfall to clear driveways, walkways, parking lots, and entrances. We also apply ice-melting products to prevent dangerous slip-and-fall conditions.",
      "With CleanGuys, you can count on professional winter maintenance without the hassle. We offer per-visit and seasonal contract options to fit your needs, with priority service for our regular clients.",
    ],
    includes: [
      "Driveway and walkway clearing",
      "Parking lot snow removal",
      "Salt and ice melt application",
      "24/7 emergency response available",
      "Seasonal contracts available",
    ],
    forWho: "Both",
  },
  {
    slug: "junk-removal",
    name: "Junk Removal",
    shortName: "Junk Removal",
    description:
      "Fast, affordable junk removal for homes and businesses. We haul away furniture, appliances, renovation debris, and more.",
    icon: Trash2,
    metaTitle: "Junk Removal in Toronto and the GTA | CleanGuys",
    metaDescription:
      "Professional junk removal in Toronto and the GTA. We haul away furniture, appliances, renovation debris and unwanted items fast. Get a free estimate today.",
    heroImage: "/images/junk-removal.jpg",
    fullDescription: [
      "Clutter piling up? CleanGuys provides fast, reliable junk removal services throughout Toronto and the Greater Toronto Area. Our team handles everything from single-item pickups to full property cleanouts, making the process simple and stress-free.",
      "We remove furniture, appliances, electronics, renovation debris, yard waste, and general household junk. Our crew does all the heavy lifting, and we responsibly dispose of items by donating, recycling, or properly discarding them wherever possible.",
      "Whether you're decluttering your home, clearing out an estate, or cleaning up after a renovation, CleanGuys gets the job done quickly and affordably. No job is too big or too small: we show up, haul it away, and leave the space clean.",
    ],
    includes: [
      "Furniture and appliance removal",
      "Renovation and construction debris",
      "Electronic waste disposal",
      "Full property and estate cleanouts",
      "Responsible recycling and donation drop-off",
    ],
    forWho: "Both",
  },
  {
    slug: "leaf-cleanup",
    name: "Leaf Cleanup",
    shortName: "Leaves",
    description:
      "Fall leaves raked, blown, bagged and taken away. Lawns, beds, walkways and driveways left clear before the snow.",
    icon: Leaf,
    metaTitle: "Leaf Cleanup and Removal in Toronto and the GTA | CleanGuys",
    metaDescription:
      "Fall leaf cleanup in Toronto and the GTA. Leaves raked, bagged and removed from lawns, beds and driveways, once or on a schedule. Get a free estimate.",
    heroImage: "/images/landscaping.jpg",
    fullDescription: [
      "Wet leaves smother grass, block drains and make walkways slippery. CleanGuys clears them from your whole property and takes them away, so you have nothing to bag or drag to the curb.",
      "Book one visit once the trees are bare, or two or three through the fall if your yard has a lot of trees. We work around beds and hedges and finish with the paths, steps and driveway.",
      "Many clients add gutter cleaning to the same visit, because the leaves on the lawn are usually in the eavestroughs too.",
    ],
    includes: [
      "Raking and blowing of lawns and beds",
      "Walkways, steps and driveway cleared",
      "Leaves bagged and removed",
      "Window wells and drain covers cleared",
      "One visit or several through the fall",
    ],
    forWho: "Both",
  },
  {
    slug: "spring-cleanup",
    name: "Spring Cleanup",
    shortName: "Spring",
    description:
      "The yard cleared and tidied after winter: branches, old leaves, salt and grit gone, beds edged and ready for the season.",
    icon: Sprout,
    metaTitle: "Spring Yard Cleanup in Toronto and the GTA | CleanGuys",
    metaDescription:
      "Spring yard cleanup in Toronto and the GTA. Branches, old leaves, salt and grit cleared, lawns raked and beds edged after winter. Get a free estimate.",
    heroImage: "/images/landscaping.jpg",
    fullDescription: [
      "Winter leaves branches, matted leaves, road salt and grit behind. A spring cleanup resets the outside of your property in one visit, so the lawn can grow and the place looks cared for again.",
      "We clear and rake the lawn, tidy and edge the beds, sweep the hard surfaces and take all the waste away. Homes, townhouse complexes and commercial lots are all welcome.",
      "Crews book up early in the season. Ask for your estimate before the snow is fully gone to get an early date.",
    ],
    includes: [
      "Branches, leaves and winter debris removed",
      "Lawn raked and thatch loosened",
      "Garden beds cleared and edged",
      "Salt and grit swept from walkways and driveway",
      "All yard waste taken away",
    ],
    forWho: "Both",
  },
]

export function getServiceBySlug(slug: string): Service | undefined {
  return services.find((service) => service.slug === slug)
}

export function getOtherServices(currentSlug: string): Service[] {
  return services.filter((service) => service.slug !== currentSlug)
}
