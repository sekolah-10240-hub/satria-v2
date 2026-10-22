import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  distDir: process.env.SATRIA_LOCAL_DISABLE_CACHE === '1' ? '.next-local' : '.next',
  webpack(config, { dev }) {
    // Avoid reading stale filesystem cache when running from the local launcher.
    if (dev && process.env.SATRIA_LOCAL_DISABLE_CACHE === '1') config.cache = false;
    return config;
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: false,
  },
  env: {
    NEXT_PUBLIC_SUPABASE_URL:
      process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://nwteasmqpclaequuzdbl.supabase.co',
    NEXT_PUBLIC_SUPABASE_ANON_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im53dGVhc21xcGNsYWVxdXV6ZGJsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkyNjMxNDQsImV4cCI6MjEwNDgzOTE0NH0.Kn87CpLXSjCkq5S5eSY7_WrLkmR0tAm7uLeUOW1wjHs',
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '*.supabase.co' },
    ],
  },
};

export default nextConfig;
