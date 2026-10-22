import type { NextConfig } from 'next';

const requiredVercelEnv = [
  'NEXT_PUBLIC_SUPABASE_URL',
  'NEXT_PUBLIC_SUPABASE_ANON_KEY',
  'NEXT_PUBLIC_SATRIA_API_URL',
];
if (process.env.VERCEL === '1') {
  const missing = requiredVercelEnv.filter((name) => !process.env[name]);
  if (missing.length) throw new Error(`Missing Vercel environment variables: ${missing.join(', ')}`);
}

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
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '*.supabase.co' },
    ],
  },
};

export default nextConfig;
