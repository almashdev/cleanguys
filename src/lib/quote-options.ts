// The services offered in the quote form, by the slug the database knows (app.service). A unit test holds this list
// equal to the seeded catalogue, so the form never offers a service the database refuses.
export const QUOTE_SERVICES = [
  { slug: 'window-cleaning', name: 'Window Cleaning' },
  { slug: 'gutter-cleaning', name: 'Gutter Cleaning' },
  { slug: 'pressure-washing', name: 'Pressure Washing' },
  { slug: 'driveway-sealing', name: 'Driveway Sealing' },
  { slug: 'landscaping', name: 'Landscaping' },
  { slug: 'snow-removal', name: 'Snow Removal' },
  { slug: 'junk-removal', name: 'Junk Removal' },
  { slug: 'leaf-cleanup', name: 'Leaf Cleanup' },
  { slug: 'spring-cleanup', name: 'Spring Cleanup' }
] as const;
