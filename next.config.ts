import type { NextConfig } from 'next';
import { SCHEMA_MARKER } from './src/lib/schema-marker';

// Standalone build for one container behind Caddy. Every response says which schema it was built for.
const config: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: { externalDir: true },
  images: { unoptimized: true },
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
      { source: '/locations', destination: '/services', permanent: true }
    ];
  }
};
export default config;
