import type { NextConfig } from 'next';
import { SCHEMA_MARKER } from './src/lib/schema-marker';

// Standalone build for one container behind Caddy. Every response says which schema it was built for.
const config: NextConfig = {
  output: 'standalone',
  reactStrictMode: true,
  poweredByHeader: false,
  experimental: { externalDir: true },
  images: { unoptimized: true },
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
