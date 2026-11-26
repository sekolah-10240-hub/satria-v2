const { normalizeSupabaseUrl } = require('./_lib/supabase-url');
const SUPABASE_URL = normalizeSupabaseUrl(process.env.SUPABASE_URL || 'https://nwteasmqpclaequuzdbl.supabase.co');
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY
  || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im53dGVhc21xcGNsYWVxdXV6ZGJsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkyNjMxNDQsImV4cCI6MjEwNDgzOTE0NH0.Kn87CpLXSjCkq5S5eSY7_WrLkmR0tAm7uLeUOW1wjHs';

module.exports = async (req, res) => {
  const origin = req.headers['x-forwarded-proto']
    ? `${req.headers['x-forwarded-proto']}://${req.headers.host}`
    : `https://${req.headers.host}`;

  let primaryColor = '#184D47';

  try {
    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/settings?select=primary_color&limit=1`,
      {
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
      }
    );
    if (response.ok) {
      const rows = await response.json();
      const s = rows[0];
      if (s) {
        primaryColor = s.primary_color || primaryColor;
      }
    }
  } catch {
    /* fallback ke lalai */
  }

  const icon192 = `${origin}/assets/icons/icon-192.png`;
  const icon512 = `${origin}/assets/icons/icon-512.png`;
  const manifest = {
    name: 'SATRIA - Sistem Kehadiran',
    short_name: 'SATRIA',
    description: 'Sistem Automasi dan Teknologi Rekod Integrasi Kehadiran',
    start_url: '/index.html',
    display: 'standalone',
    orientation: 'portrait-primary',
    background_color: primaryColor,
    theme_color: primaryColor,
    lang: 'ms',
    scope: '/',
    categories: ['education', 'productivity'],
    icons: [
      { src: icon192, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: icon512, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: icon512, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      {
        name: 'Dashboard Guru',
        url: '/pages/teacher/dashboard.html',
        description: 'Punch kehadiran',
      },
    ],
  };

  res.setHeader('Content-Type', 'application/manifest+json');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.status(200).json(manifest);
};
