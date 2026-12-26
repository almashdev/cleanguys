import type { NextConfig } from 'next';
import { SCHEMA_MARKER } from './src/lib/schema-marker';

// Standalone build for one container behind Caddy. Every response says which schema it was built for.
const config: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  // uploads (insurance proof, job photos) come through server actions: a phone photo or a PDF is up to 15 MB
  experimental: { externalDir: true, serverActions: { bodySizeLimit: '16mb' }, proxyClientMaxBodySize: '16mb' },
  images: { unoptimized: true },
  // the world place files and the local figures are read at run time by the grid pages and sitemaps (almash REQ-071)
  outputFileTracingIncludes: Object.fromEntries(['/get/[...slug]', '/versus/[...slug]', '/in', '/in/[...slug]', '/sitemap-grid.xml', '/sitemaps/[file]'].map((r) => [r, ['./node_modules/@almash/kit/data/world-places/*', './node_modules/@almash/kit/data/place-data/*']])),
  // the Search Console and Bing verification slot (kit 0.1.7)
  async rewrites() {
    return [
      { source: '/:file(google[0-9a-z]+\\.html)', destination: '/api/site-verification/:file' },
      { source: '/BingSiteAuth.xml', destination: '/api/site-verification/BingSiteAuth.xml' }
    ];
  },
  async headers() {
    return [{ source: '/:path*', headers: [{ key: 'x-almash-schema', value: SCHEMA_MARKER }] }];
  },
  async redirects() {
    return [
      { source: '/admin/login', destination: '/sign-in', permanent: false },
      { source: '/locations', destination: '/services', permanent: true },
      { source: '/images/:name(commercial-building|driveway-sealing|gutter-cleaning|landscaping|pressure-washing|snow-removal|team-work|window-cleaning).jpg', destination: '/images/:name.webp', permanent: true }
    ];
  }
};
export default config;
