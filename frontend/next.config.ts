import type { NextConfig } from 'next';

// When set, /api/* is proxied to the Express backend so the session cookie stays same-origin.
const backendUrl = process.env.BACKEND_URL?.replace(/\/$/, '');

const nextConfig: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  compress: true,
  experimental: {
    optimizePackageImports: ['lucide-react', '@react-three/drei', 'three'],
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=(self)' },
        ],
      },
    ];
  },
  async rewrites() {
    if (!backendUrl) return [];
    return { beforeFiles: [{ source: '/api/:path*', destination: `${backendUrl}/api/:path*` }] };
  },
};

export default nextConfig;
