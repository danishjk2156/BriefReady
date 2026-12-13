import type { NextConfig } from 'next';

// When set, Express backend API routes are proxied so session cookies stay same-origin.
const backendUrl = process.env.BACKEND_URL?.replace(/\/api\/?$/i, '').replace(/\/$/, '');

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
    return {
      beforeFiles: [
        { source: '/api/health', destination: `${backendUrl}/api/health` },
        { source: '/api/auth/:path*', destination: `${backendUrl}/api/auth/:path*` },
        { source: '/api/projects', destination: `${backendUrl}/api/projects` },
        { source: '/api/projects/:path*', destination: `${backendUrl}/api/projects/:path*` },
        { source: '/api/clarity/:path*', destination: `${backendUrl}/api/clarity/:path*` },
        { source: '/api/attachments/:path*', destination: `${backendUrl}/api/attachments/:path*` },
        { source: '/api/speech/:path*', destination: `${backendUrl}/api/speech/:path*` },
      ],
    };
  },
};

export default nextConfig;
