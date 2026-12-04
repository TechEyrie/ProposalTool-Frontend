import type { NextConfig } from 'next';

/**
 * The browser always talks to /api on this origin. Locally that is proxied to
 * the Express server on 4000, which keeps session cookies same-site. In
 * production set API_UPSTREAM to the Render URL to keep the same benefit (or
 * point NEXT_PUBLIC_API_BASE_URL at the API host directly).
 */
const upstream = process.env.API_UPSTREAM?.replace(/\/$/, '') || 'http://127.0.0.1:4000';

const nextConfig: NextConfig = {
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: `${upstream}/api/:path*`,
      },
    ];
  },
};

export default nextConfig;
